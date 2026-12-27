<script lang="ts">
  import { onDestroy } from 'svelte';
  import type {
    Attachment,
    Book,
    BookTheme,
    SearchHit,
    SpreadBundle,
    SpreadEntry,
    SpreadSide,
  } from '../lib/bridge';
  import { closeWindow, minimizeWindow, startDragWindow } from '../lib/bridge';
  import { BOOK_THEMES, COVER_FABRICS } from '../lib/themes';
  import {
    EDO_ASCII_ARTWORKS,
    EDO_ASCII_LIST,
    getEntryArt,
    setEntryArt,
    type EdoArtId,
  } from '../lib/edoArtCatalog';
  import {
    EVERYDAY_MOODS,
    QUICK_CONTEXT_TAGS,
    moodFromEmotions,
    type EverydayMood,
  } from '../lib/moods';
  import { fileToCompactDataUrl, type PhotoRenderStyle } from '../lib/photoMemories';
  import {
    applyInkFont,
    getSavedInkFont,
    INK_FONT_LIST,
    type InkFontId,
  } from '../lib/inkFonts';
  import {
    isSoundEnabled,
    playHankoStampSound,
    playPaperTurnSound,
    setSoundEnabled,
  } from '../lib/edoAudio';
  import PhotoMemoryCard from './PhotoMemoryCard.svelte';
  import RibbonIndexPopup from './RibbonIndexPopup.svelte';
  import BurnRitualModal from './BurnRitualModal.svelte';

  interface Props {
    book: Book;
    bundles: SpreadBundle[];
    currentIndex: number;
    coverArtId: EdoArtId;
    saving: boolean;
    syncConnected?: boolean;
    mouseX?: number;
    mouseY?: number;
    onSelectIndex: (index: number) => void;
    onNewSpread: () => Promise<void>;
    onUpdateEntry: (entry: SpreadEntry) => void;
    onChangeTheme: (theme: BookTheme) => void;
    onAddAttachment: (req: {
      kind: Attachment['kind'];
      side: SpreadSide;
      title: string;
      ascii_payload: string | null;
      blob_ref: string | null;
      duration_ms: number | null;
    }) => Promise<void>;
    onDeleteAttachment: (id: string) => Promise<void>;
    onToggleBookmark: (entryId: string, bookmarked: boolean) => Promise<void>;
    onBurnEntry: (entryId: string, hardWipe: boolean) => Promise<void>;
    onSearch: (query: string) => Promise<SearchHit[]>;
    onOpenAlmanac: () => void;
    onOpenSync: () => void;
    onCloseBook: () => void;
    onOpenShelf: () => void;
  }

  let {
    book,
    bundles,
    currentIndex,
    coverArtId,
    saving,
    syncConnected = false,
    mouseX = 0,
    mouseY = 0,
    onSelectIndex,
    onNewSpread,
    onUpdateEntry,
    onChangeTheme,
    onAddAttachment,
    onDeleteAttachment,
    onToggleBookmark,
    onBurnEntry,
    onSearch,
    onOpenAlmanac,
    onOpenSync,
    onCloseBook,
    onOpenShelf,
  }: Props = $props();

  let indexOpen = $state(false);
  let artPickerOpen = $state(false);
  let notePopoverOpen = $state(false);
  let voicePopoverOpen = $state(false);
  let moreMenuOpen = $state(false);
  let burnModalOpen = $state(false);
  let plateLightboxOpen = $state(false);
  let voiceTitle = $state('');
  let voiceSeconds = $state(24);
  let playingVoiceId = $state<string | null>(null);
  let recordingMic = $state(false);
  let recordedAudioUrl = $state<string | null>(null);
  let micError = $state<string | null>(null);
  let mediaRecorder: MediaRecorder | null = null;
  let mediaStream: MediaStream | null = null;
  let recTimer: ReturnType<typeof setInterval> | null = null;
  let activeAudioEl: HTMLAudioElement | null = null;
  let stopRecordingPromise: Promise<string | null> | null = null;
  let resolveStopRecording: ((url: string | null) => void) | null = null;
  let flipTimerA: ReturnType<typeof setTimeout> | null = null;
  let flipTimerB: ReturnType<typeof setTimeout> | null = null;
  const cyclingPhotoIds = new Set<string>();
  let lightboxAttachment = $state<Attachment | null>(null);
  let muted = $state(!isSoundEnabled());
  let flippingDir = $state<'next' | 'prev' | null>(null);
  let dragOverSide = $state<SpreadSide | null>(null);
  let entryArtOverride = $state<Record<string, EdoArtId>>({});

  let noteText = $state('');
  let noteColor = $state<'ochre' | 'blush' | 'sage' | 'indigo'>('ochre');
  let noteSide = $state<SpreadSide>('left_day');

  let flapOpen = $state(false);
  let capsuleDays = $state(7);
  let burnHardWipe = $state(false);
  let activeInkFont = $state<InkFontId>(getSavedInkFont());

  function selectInkFont(id: InkFontId): void {
    playPaperTurnSound();
    activeInkFont = id;
    applyInkFont(id);
  }

  let photoInputEl: HTMLInputElement | undefined = $state();
  let photoTargetSide = $state<SpreadSide>('left_day');

  const currentBundle = $derived(bundles[currentIndex] ?? null);
  const currentEntry = $derived(currentBundle?.entry ?? null);
  const attachments = $derived(currentBundle?.attachments ?? []);
  const theme = $derived(BOOK_THEMES[book.theme] ?? BOOK_THEMES.washi_ink);
  const fabric = $derived(COVER_FABRICS[book.cover_fabric] ?? COVER_FABRICS.indigo_cloth);
  const themeList = Object.values(BOOK_THEMES);

  const canGoPrev = $derived(currentIndex > 0);
  const canGoNext = $derived(currentIndex < bundles.length - 1);

  const activeMood = $derived(
    currentEntry ? moodFromEmotions(currentEntry.emotions) : EVERYDAY_MOODS[2],
  );

  const activeArt = $derived.by(() => {
    if (!currentEntry) return EDO_ASCII_ARTWORKS[coverArtId] ?? EDO_ASCII_ARTWORKS.great_wave;
    const explicit = entryArtOverride[currentEntry.id];
    if (explicit && EDO_ASCII_ARTWORKS[explicit]) return EDO_ASCII_ARTWORKS[explicit];
    const stored = getEntryArt(currentEntry.id, activeMood.artId);
    return EDO_ASCII_ARTWORKS[stored] ?? EDO_ASCII_ARTWORKS.great_wave;
  });

  const leftPhotos = $derived(
    attachments.filter((a) => a.kind === 'photo_ascii_polaroid' && a.side === 'left_day'),
  );
  const rightPhotos = $derived(
    attachments.filter((a) => a.kind === 'photo_ascii_polaroid' && a.side === 'right_truth'),
  );
  const leftVoices = $derived(
    attachments.filter((a) => a.kind === 'voice_memo'),
  );
  const leftNotes = $derived(
    attachments.filter((a) => a.kind === 'margin_note' && a.side === 'left_day'),
  );

  function formatVoiceDur(ms: number | null): string {
    const secs = Math.max(0, Math.round((ms ?? 24000) / 1000));
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${mins}:${String(rem).padStart(2, '0')}`;
  }

  function cleanupAudioAndMic(): void {
    recordingMic = false;
    if (recTimer) {
      clearInterval(recTimer);
      recTimer = null;
    }
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      try {
        mediaRecorder.stop();
      } catch {
        // ignore stop errors on teardown
      }
    }
    mediaRecorder = null;
    mediaStream?.getTracks().forEach((t) => t.stop());
    mediaStream = null;
    if (resolveStopRecording) {
      resolveStopRecording(recordedAudioUrl);
      resolveStopRecording = null;
    }
    stopRecordingPromise = null;
    if (activeAudioEl) {
      activeAudioEl.pause();
      activeAudioEl = null;
    }
    playingVoiceId = null;
  }

  onDestroy(() => {
    cleanupAudioAndMic();
    if (flipTimerA) clearTimeout(flipTimerA);
    if (flipTimerB) clearTimeout(flipTimerB);
  });

  async function stopMicRecording(): Promise<string | null> {
    recordingMic = false;
    if (recTimer) {
      clearInterval(recTimer);
      recTimer = null;
    }
    const waiter = stopRecordingPromise;
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.stop();
    }
    mediaStream?.getTracks().forEach((t) => t.stop());
    mediaStream = null;
    if (waiter) {
      return waiter;
    }
    return recordedAudioUrl;
  }

  async function toggleMicRecording(): Promise<void> {
    micError = null;
    if (recordingMic) {
      await stopMicRecording();
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      micError = 'Microphone API unavailable here — adjust duration slider below.';
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStream = stream;
      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorder = recorder;
      recordedAudioUrl = null;
      voiceSeconds = 1;
      recordingMic = true;

      stopRecordingPromise = new Promise<string | null>((resolve) => {
        resolveStopRecording = resolve;
      });

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = typeof reader.result === 'string' ? reader.result : null;
          recordedAudioUrl = result;
          resolveStopRecording?.(result);
          resolveStopRecording = null;
          stopRecordingPromise = null;
        };
        reader.onerror = () => {
          resolveStopRecording?.(null);
          resolveStopRecording = null;
          stopRecordingPromise = null;
        };
        reader.readAsDataURL(blob);
      };
      recorder.start();
      recTimer = setInterval(() => {
        voiceSeconds = Math.min(180, voiceSeconds + 1);
      }, 1000);
    } catch (err) {
      recordingMic = false;
      micError = err instanceof Error ? err.message : 'Microphone permission denied';
    }
  }

  function toggleVoicePlayback(voice: Attachment): void {
    if (activeAudioEl) {
      activeAudioEl.pause();
      activeAudioEl = null;
    }
    if (playingVoiceId === voice.id) {
      playingVoiceId = null;
      return;
    }
    if (!voice.blob_ref || !voice.blob_ref.startsWith('data:audio') || typeof Audio === 'undefined') {
      playingVoiceId = null;
      return;
    }
    playingVoiceId = voice.id;
    const audio = new Audio(voice.blob_ref);
    activeAudioEl = audio;
    audio.onended = () => {
      playingVoiceId = null;
      activeAudioEl = null;
    };
    void audio.play().catch(() => {
      playingVoiceId = null;
      activeAudioEl = null;
    });
  }

  async function pinVoiceMemo(): Promise<void> {
    if (!currentEntry || isEntryReadOnly) return;
    let audioUrl = recordedAudioUrl;
    if (recordingMic) {
      audioUrl = await stopMicRecording();
    }
    playPaperTurnSound();
    await onAddAttachment({
      kind: 'voice_memo',
      side: 'left_day',
      title: voiceTitle.trim() || 'Quiet voice reflection',
      ascii_payload: audioUrl ? 'recorded_audio' : null,
      blob_ref: audioUrl,
      duration_ms: Math.max(1, voiceSeconds) * 1000,
    });
    voiceTitle = '';
    voiceSeconds = 24;
    recordedAudioUrl = null;
    micError = null;
    voicePopoverOpen = false;
  }
  const rightNotes = $derived(
    attachments.filter((a) => a.kind === 'margin_note' && a.side === 'right_truth'),
  );

  const isTimeCapsuleLocked = $derived(
    Boolean(
      currentEntry?.time_capsule_unlock_at &&
        new Date(currentEntry.time_capsule_unlock_at).getTime() > Date.now(),
    ),
  );
  const isEntryReadOnly = $derived(Boolean(currentEntry?.burned_at || isTimeCapsuleLocked));

  $effect(() => {
    void currentEntry?.id;
    flapOpen = false;
  });

  // Subtle Octopath 2.5D diorama tilt (gentle enough that writing stays tack-sharp)
  const bookTilt = $derived(
    `rotateY(${(mouseX * 1.8).toFixed(2)}deg) rotateX(${(1.2 - mouseY * 1.4).toFixed(2)}deg)`,
  );

  function toKanjiNumber(n: number): string {
    const digits = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
    if (n <= 9) return digits[n] ?? String(n);
    if (n === 10) return '十';
    if (n < 20) return `十${digits[n - 10]}`;
    return String(n)
      .split('')
      .map((d) => digits[Number(d)] ?? d)
      .join('');
  }

  function patchEntry(patch: Partial<SpreadEntry>): void {
    if (!currentEntry || isEntryReadOnly) return;
    onUpdateEntry({ ...currentEntry, ...patch });
  }

  function flipPage(dir: 'next' | 'prev'): void {
    if (flippingDir) return;
    const nextIdx = dir === 'next' ? currentIndex + 1 : currentIndex - 1;
    if (nextIdx < 0 || nextIdx >= bundles.length) return;
    playPaperTurnSound();
    flippingDir = dir;
    if (flipTimerA) clearTimeout(flipTimerA);
    if (flipTimerB) clearTimeout(flipTimerB);
    flipTimerA = setTimeout(() => {
      onSelectIndex(nextIdx);
    }, 125);
    flipTimerB = setTimeout(() => {
      flippingDir = null;
    }, 260);
  }

  function selectEverydayMood(mood: EverydayMood): void {
    if (!currentEntry || isEntryReadOnly) return;
    playHankoStampSound();
    setEntryArt(currentEntry.id, mood.artId);
    entryArtOverride = { ...entryArtOverride, [currentEntry.id]: mood.artId };
    patchEntry({
      emotions: [
        {
          kind: mood.backendEmotion,
          intensity: mood.defaultIntensity,
          label: mood.label,
        },
      ],
      energy_level: mood.energy,
      calm_level: mood.calm,
    });
  }

  function toggleContextTag(tag: string): void {
    if (!currentEntry || isEntryReadOnly) return;
    const exists = currentEntry.tags.includes(tag);
    const nextTags = exists
      ? currentEntry.tags.filter((t) => t !== tag)
      : [...currentEntry.tags, tag];
    patchEntry({ tags: nextTags });
  }

  function chooseEntryArtwork(artId: EdoArtId): void {
    if (!currentEntry) return;
    playPaperTurnSound();
    setEntryArt(currentEntry.id, artId);
    entryArtOverride = { ...entryArtOverride, [currentEntry.id]: artId };
    artPickerOpen = false;
  }

  async function addPhotoFile(file: File, side: SpreadSide): Promise<void> {
    if (isEntryReadOnly || !file.type.startsWith('image/')) return;
    playPaperTurnSound();
    const compactDataUrl = await fileToCompactDataUrl(file, 960);
    const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 42) || 'Photo Memory';
    await onAddAttachment({
      kind: 'photo_ascii_polaroid',
      side,
      title: cleanName,
      ascii_payload: 'ascii',
      blob_ref: compactDataUrl,
      duration_ms: null,
    });
  }

  async function handleFileInput(e: Event): Promise<void> {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    await addPhotoFile(file, photoTargetSide);
  }

  async function handlePaste(e: ClipboardEvent): Promise<void> {
    if (isEntryReadOnly || burnModalOpen || voicePopoverOpen || notePopoverOpen || moreMenuOpen) {
      return;
    }
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          await addPhotoFile(file, 'left_day');
          return;
        }
      }
    }
  }

  async function handleDrop(side: SpreadSide, e: DragEvent): Promise<void> {
    e.preventDefault();
    dragOverSide = null;
    if (isEntryReadOnly) return;
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith('image/')) {
      await addPhotoFile(file, side);
    }
  }

  async function cyclePhotoStyle(att: Attachment, nextStyle: PhotoRenderStyle): Promise<void> {
    if (isEntryReadOnly || cyclingPhotoIds.has(att.id)) return;
    cyclingPhotoIds.add(att.id);
    try {
      playPaperTurnSound();
      // Add styled replacement before deleting old attachment so failures never lose the photo.
      await onAddAttachment({
        kind: 'photo_ascii_polaroid',
        side: att.side,
        title: att.title,
        ascii_payload: nextStyle,
        blob_ref: att.blob_ref,
        duration_ms: null,
      });
      await onDeleteAttachment(att.id);
    } finally {
      cyclingPhotoIds.delete(att.id);
    }
  }

  async function pinNoteSlip(): Promise<void> {
    if (isEntryReadOnly) return;
    const clean = noteText.trim();
    if (!clean) return;
    playPaperTurnSound();
    await onAddAttachment({
      kind: 'margin_note',
      side: noteSide,
      title: noteColor,
      ascii_payload: clean,
      blob_ref: null,
      duration_ms: null,
    });
    noteText = '';
    notePopoverOpen = false;
  }

  function toggleSecretFlap(): void {
    if (!currentEntry) return;
    if (currentEntry.sealed_flap !== null) {
      patchEntry({ sealed_flap: null });
      flapOpen = false;
    } else {
      patchEntry({ sealed_flap: 'Only for myself…' });
      flapOpen = true;
    }
    moreMenuOpen = false;
  }

  function sealTimeCapsule(): void {
    if (!currentEntry) return;
    const unlock = new Date(Date.now() + capsuleDays * 86_400_000).toISOString();
    patchEntry({ time_capsule_unlock_at: unlock });
    moreMenuOpen = false;
  }

  function toggleMute(): void {
    muted = !muted;
    setSoundEnabled(!muted);
  }
</script>

<svelte:window onpaste={(e) => void handlePaste(e)} />

<input
  bind:this={photoInputEl}
  type="file"
  accept="image/*"
  class="hidden-file-input"
  onchange={(e) => void handleFileInput(e)}
/>

{#if currentEntry}
  <div
    class="hd2d-spread-stage"
    style="
      --paper-base: {theme.paperBase};
      --paper-tint: {theme.paperTint};
      --paper-rule: {theme.paperRule};
      --page-stack: {theme.pageStack};
      --ink-primary: {theme.inkPrimary};
      --ink-muted: {theme.inkMuted};
      --ink-mist: {theme.inkMist};
      --vermilion: {theme.vermilion};
      --board-col: {fabric.base};
    "
  >
    <!-- Octopath x Eastward x Okami Floating Semi-3D Open Book Diorama -->
    <div class="hd2d-open-book" style="transform: {bookTilt};">
      <div class="spread-diorama-shadow" aria-hidden="true"></div>
      <span class="board-corner tl" aria-hidden="true"></span>
      <span class="board-corner tr" aria-hidden="true"></span>
      <span class="board-corner bl" aria-hidden="true"></span>
      <span class="board-corner br" aria-hidden="true"></span>

      <!-- Left & Right Thick Multi-Leaf Deckle Paper Stacks -->
      <div class="leaf-stack left" aria-hidden="true"></div>
      <div class="leaf-stack right" aria-hidden="true"></div>

      <!-- Supple Hand-Ruled Washi Double-Page Spread -->
      <div class="paper-spread">
        <!-- Quiet Top Bar with Crimson Silk Ribbon -->
        <div class="top-whisper-bar">
          <div class="tw-left">
            <button type="button" class="whisper-link" onclick={onOpenShelf} aria-label="Open Library Shelf">
              ← Shelf
            </button>
            <span class="tw-dot">·</span>
            <button type="button" class="whisper-link" onclick={onCloseBook} aria-label="Close Book Cover">
              Close Book
            </button>
          </div>

          <button
            type="button"
            class="ribbon-bookmark"
            onclick={() => {
              playPaperTurnSound();
              indexOpen = true;
            }}
            aria-label="Pull Silk Ribbon for Index and Search"
          >
            <span>栞</span>
            <small>Index · Search</small>
          </button>

          <div class="tw-right">
            <span class="save-badge">{saving ? 'Saving…' : 'Saved'}</span>
            <button
              type="button"
              class="mini-ctrl"
              onclick={onOpenAlmanac}
              aria-label="Open Koyomi Mood Almanac"
              title="Koyomi Mood Almanac & Time Capsules"
            >
              暦
            </button>
            <button
              type="button"
              class="mini-ctrl"
              onclick={onOpenSync}
              aria-label="Open Sync and Vault Lock"
              title={syncConnected ? 'Encrypted Sync Connected' : 'Encrypted Sync & Vault Lock'}
            >
              {syncConnected ? '雲' : '鎖'}
            </button>
            <button
              type="button"
              class="mini-ctrl"
              onclick={() => void onToggleBookmark(currentEntry.id, !currentEntry.is_bookmarked)}
              aria-label="Toggle Bookmark"
              title="Bookmark leaf"
            >
              {currentEntry.is_bookmarked ? '★' : '☆'}
            </button>
            <button
              type="button"
              class="mini-ctrl"
              onclick={toggleMute}
              aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
              title={muted ? 'Unmute sounds' : 'Mute sounds'}
            >
              {muted ? '×' : '♪'}
            </button>
            <button
              type="button"
              class="mini-ctrl drag"
              onpointerdown={() => void startDragWindow()}
              aria-label="Drag book"
              title="Drag floating book"
            >
              ✥
            </button>
            <button type="button" class="mini-ctrl" onclick={() => void minimizeWindow()} aria-label="Minimize">−</button>
            <button type="button" class="mini-ctrl close" onclick={() => void closeWindow()} aria-label="Close">×</button>
          </div>
        </div>

        <!-- Double-Page Writing Grid -->
        <div class="double-page-grid">
          <!-- LEFT PAGE: THE DAY + SHIORI HIGH-RENDER EDO ASCII HEADER PLATE -->
          <section
            class={['folio-page left-page', dragOverSide === 'left_day' && 'drop-highlight']}
            aria-label="Left Page: The Day"
            ondragover={(e) => {
              e.preventDefault();
              dragOverSide = 'left_day';
            }}
            ondragleave={() => (dragOverSide = null)}
            ondrop={(e) => void handleDrop('left_day', e)}
          >
            <header class="folio-top">
              <div class="date-tag">
                <span class="date-kanji">昼</span>
                <div>
                  <time>{currentEntry.entry_date}</time>
                  <small>THE DAY</small>
                </div>
              </div>
              <button
                type="button"
                class="art-swap-chip"
                onclick={() => {
                  playPaperTurnSound();
                  artPickerOpen = !artPickerOpen;
                }}
                aria-label="Change Edo ASCII Artwork"
              >
                {activeArt.kanji} · {activeArt.title} ▾
              </button>
            </header>

            <!-- Recessed Shiori High-Render Colored ASCII Edo Masterpiece Banner -->
            <button
              type="button"
              class="ascii-banner-plate"
              onclick={() => {
                playPaperTurnSound();
                plateLightboxOpen = true;
              }}
              aria-label={`${activeArt.title} by ${activeArt.artist} — click to expand full Edo ASCII plate`}
            >
              <img
                src={activeArt.bannerAsciiUrl}
                alt={`${activeArt.title} rendered in high-render colored ASCII`}
                class="ascii-banner-img"
              />
              <span class="banner-credit">{activeArt.artist} · Tap to expand ⤢</span>
            </button>

            {#if currentEntry.burned_at}
              <div class="sealed-state">
                <span>灰</span>
                <p>This leaf was offered to the Burn Ritual.</p>
              </div>
            {:else if isTimeCapsuleLocked}
              <div class="sealed-state">
                <span>封</span>
                <p>Time Capsule sealed until {currentEntry.time_capsule_unlock_at?.slice(0, 10)}.</p>
              </div>
            {:else}
              <input
                type="text"
                class="entry-title-in"
                value={currentEntry.title}
                placeholder="Give today a title…"
                oninput={(e) => patchEntry({ title: e.currentTarget.value })}
              />

              <div class="page-scroll">
                <textarea
                  class={['washi-prose', (leftPhotos.length > 0 || leftNotes.length > 0) && 'with-media']}
                  value={currentEntry.day_narrative}
                  placeholder="Write what happened today… Paste (Ctrl+V) or drop any photo to turn it into High-Render ASCII or a Polaroid."
                  oninput={(e) => patchEntry({ day_narrative: e.currentTarget.value })}
                ></textarea>

                {#if leftPhotos.length > 0}
                  <div class="photo-gallery">
                    {#each leftPhotos as att (att.id)}
                      <PhotoMemoryCard
                        attachment={att}
                        onCycleStyle={(a, s) => void cyclePhotoStyle(a, s)}
                        onDelete={(id) => void onDeleteAttachment(id)}
                        onPreview={(a) => (lightboxAttachment = a)}
                      />
                    {/each}
                  </div>
                {/if}

                {#if leftVoices.length > 0}
                  <div class="voice-stack">
                    {#each leftVoices as voice (voice.id)}
                      <div class={['voice-slip', playingVoiceId === voice.id && 'playing']}>
                        <button
                          type="button"
                          class="voice-play"
                          onclick={() => toggleVoicePlayback(voice)}
                          aria-label="Play voice memo"
                        >
                          {playingVoiceId === voice.id ? '■' : '▶'}
                        </button>
                        <div class="voice-body">
                          <strong>{voice.title || 'Voice reflection'}</strong>
                          <span class="voice-bars" aria-hidden="true">
                            {#each [6, 12, 8, 15, 7, 13, 9, 14, 6, 11, 8, 12] as h, idx (idx)}
                              <i style="height: {h}px;"></i>
                            {/each}
                          </span>
                        </div>
                        <small>{formatVoiceDur(voice.duration_ms)}</small>
                        <button type="button" class="note-rm" onclick={() => void onDeleteAttachment(voice.id)}>×</button>
                      </div>
                    {/each}
                  </div>
                {/if}

                {#if leftNotes.length > 0}
                  <div class="notes-stack">
                    {#each leftNotes as note (note.id)}
                      <aside class={['washi-note', note.title || 'ochre']}>
                        <button type="button" class="note-rm" onclick={() => void onDeleteAttachment(note.id)}>×</button>
                        <p>{note.ascii_payload}</p>
                      </aside>
                    {/each}
                  </div>
                {/if}
              </div>
            {/if}

            <footer class="folio-bottom">
              <button
                type="button"
                class="turn-btn"
                disabled={!canGoPrev}
                onclick={() => flipPage('prev')}
                aria-label="Flip to previous spread"
              >
                ← Previous
              </button>
              <span class="leaf-num">第{toKanjiNumber(currentIndex + 1)}葉</span>
            </footer>
          </section>

          <!-- Shaded 2.5D Central Spine Crease -->
          <div class="spine-gutter" aria-hidden="true"></div>

          <!-- RIGHT PAGE: HOW TODAY FELT (Eastward Pixel-Bevel Edo Mood Bar + Reflection) -->
          <section
            class={['folio-page right-page', dragOverSide === 'right_truth' && 'drop-highlight']}
            aria-label="Right Page: The Truth"
            ondragover={(e) => {
              e.preventDefault();
              dragOverSide = 'right_truth';
            }}
            ondragleave={() => (dragOverSide = null)}
            ondrop={(e) => void handleDrop('right_truth', e)}
          >
            <header class="folio-top">
              <div class="date-tag">
                <span class="date-kanji truth">心</span>
                <div>
                  <strong>How Today Felt</strong>
                  <small>{activeMood.label} · {activeMood.hint}</small>
                </div>
              </div>
            </header>

            <!-- Crisp Eastward x Okami 1-Click Everyday Mood Bar (Hand-Inked Kanji Chops!) -->
            {#if !isEntryReadOnly}
              <div class="everyday-mood-bar" role="radiogroup" aria-label="How did today go?">
                {#each EVERYDAY_MOODS as mood (mood.id)}
                  <button
                    type="button"
                    role="radio"
                    aria-checked={activeMood.id === mood.id}
                    class={['mood-chop-btn', activeMood.id === mood.id && 'selected']}
                    style="--mood-swatch: {mood.swatch};"
                    onclick={() => selectEverydayMood(mood)}
                    title={`${mood.label} — ${mood.hint}`}
                  >
                    <span class="mood-kanji-seal" aria-hidden="true">{mood.kanji}</span>
                    <span class="mood-word">{mood.shortLabel}</span>
                  </button>
                {/each}
              </div>

              <!-- Optional 1-Click Everyday Context Tags -->
              <div class="context-chips" aria-label="Optional context tags">
                {#each QUICK_CONTEXT_TAGS as tag (tag)}
                  <button
                    type="button"
                    class={['ctx-chip', currentEntry.tags.includes(tag) && 'on']}
                    onclick={() => toggleContextTag(tag)}
                  >
                    #{tag}
                  </button>
                {/each}
              </div>
            {/if}

            {#if !currentEntry.burned_at && !isTimeCapsuleLocked}
              <div class="page-scroll">
                <textarea
                  class="washi-prose right-prose"
                  value={currentEntry.truth_narrative}
                  placeholder="How are you actually feeling? Write freely…"
                  oninput={(e) => patchEntry({ truth_narrative: e.currentTarget.value })}
                ></textarea>

                {#if rightPhotos.length > 0}
                  <div class="photo-gallery">
                    {#each rightPhotos as att (att.id)}
                      <PhotoMemoryCard
                        attachment={att}
                        onCycleStyle={(a, s) => void cyclePhotoStyle(a, s)}
                        onDelete={(id) => void onDeleteAttachment(id)}
                        onPreview={(a) => (lightboxAttachment = a)}
                      />
                    {/each}
                  </div>
                {/if}

                {#if rightNotes.length > 0}
                  <div class="notes-stack">
                    {#each rightNotes as note (note.id)}
                      <aside class={['washi-note', note.title || 'blush']}>
                        <button type="button" class="note-rm" onclick={() => void onDeleteAttachment(note.id)}>×</button>
                        <p>{note.ascii_payload}</p>
                      </aside>
                    {/each}
                  </div>
                {/if}
              </div>

              {#if currentEntry.sealed_flap !== null}
                <div class="secret-crease">
                  <button
                    type="button"
                    class="crease-toggle"
                    onclick={() => {
                      playPaperTurnSound();
                      flapOpen = !flapOpen;
                    }}
                  >
                    {flapOpen ? '封 · Fold Secret Note Shut' : '封 · Lift Folded Secret Note'}
                  </button>
                  {#if flapOpen}
                    <textarea
                      class="crease-textarea"
                      rows="2"
                      value={currentEntry.sealed_flap}
                      oninput={(e) => patchEntry({ sealed_flap: e.currentTarget.value })}
                    ></textarea>
                  {/if}
                </div>
              {/if}
            {/if}

            <!-- Quiet 3-Action Page Footer (+ Photo, Note Slip, ... More) + Next Turn -->
            <footer class="folio-bottom right-foot">
              <div class="quiet-tools">
                {#if !isEntryReadOnly}
                  <button
                    type="button"
                    class="q-tool"
                    onclick={() => {
                      photoTargetSide = 'left_day';
                      photoInputEl?.click();
                    }}
                    title="Add a photo (turns into High-Render ASCII, Polaroid, or Sumi Ink Wash)"
                  >
                    ＋ Photo
                  </button>
                  <button
                    type="button"
                    class={['q-tool', voicePopoverOpen && 'active']}
                    onclick={() => {
                      voicePopoverOpen = !voicePopoverOpen;
                      notePopoverOpen = false;
                      moreMenuOpen = false;
                    }}
                  >
                    ＋ Voice
                  </button>
                  <button
                    type="button"
                    class={['q-tool', notePopoverOpen && 'active']}
                    onclick={() => {
                      notePopoverOpen = !notePopoverOpen;
                      voicePopoverOpen = false;
                      moreMenuOpen = false;
                    }}
                  >
                    Note Slip
                  </button>
                  <button
                    type="button"
                    class={['q-tool', moreMenuOpen && 'active']}
                    onclick={() => {
                      moreMenuOpen = !moreMenuOpen;
                      notePopoverOpen = false;
                    }}
                    aria-label="Paper and folio options"
                    title="Paper tone, secret note, time capsule, burn"
                  >
                    ···
                  </button>
                {/if}
              </div>

              <div class="foot-nav-right">
                <span class="leaf-count">{currentIndex + 1} / {bundles.length}</span>
                <button
                  type="button"
                  class="turn-btn"
                  disabled={!canGoNext}
                  onclick={() => flipPage('next')}
                  aria-label="Flip to next spread"
                >
                  Next →
                </button>
              </div>
            </footer>
          </section>
        </div>

        {#if flippingDir}
          <div class={['turn-leaf-anim', flippingDir]} aria-hidden="true"></div>
        {/if}
      </div>
    </div>

    <!-- High-Render Edo ASCII Artwork Picker Popover -->
    {#if artPickerOpen}
      <div class="mini-scrim" role="presentation" onclick={(e) => e.target === e.currentTarget && (artPickerOpen = false)}>
        <div class="mini-popover art-pop" role="dialog" aria-label="Choose Edo Page Artwork">
          <div class="mp-head">
            <strong>Edo High-Render ASCII Artwork</strong>
            <button type="button" onclick={() => (artPickerOpen = false)} aria-label="Close Artwork Picker">×</button>
          </div>
          <div class="mp-art-grid">
            {#each EDO_ASCII_LIST as art (art.id)}
              <button
                type="button"
                class={['mp-art-btn', activeArt.id === art.id && 'selected']}
                onclick={() => chooseEntryArtwork(art.id)}
              >
                <img src={art.thumbAsciiUrl} alt="" />
                <span class="mp-art-title">{art.title}</span>
                <small>{art.artist}</small>
              </button>
            {/each}
          </div>
        </div>
      </div>
    {/if}

    {#if notePopoverOpen}
      <div class="mini-scrim" role="presentation" onclick={(e) => e.target === e.currentTarget && (notePopoverOpen = false)}>
        <div class="mini-popover" role="dialog" aria-label="Pin Margin Note Slip">
          <div class="mp-head">
            <strong>Pin a Washi Note Slip</strong>
            <button type="button" onclick={() => (notePopoverOpen = false)} aria-label="Close Note Slip">×</button>
          </div>
          <div class="mp-row">
            <div class="swatch-group">
              {#each ['ochre', 'blush', 'sage', 'indigo'] as col (col)}
                <button
                  type="button"
                  class={['sw', col, noteColor === col && 'on']}
                  onclick={() => (noteColor = col as typeof noteColor)}
                >
                  {col}
                </button>
              {/each}
            </div>
            <div class="side-group">
              <button type="button" class={['q-tool', noteSide === 'left_day' && 'active']} onclick={() => (noteSide = 'left_day')}>Left</button>
              <button type="button" class={['q-tool', noteSide === 'right_truth' && 'active']} onclick={() => (noteSide = 'right_truth')}>Right</button>
            </div>
          </div>
          <textarea
            rows="3"
            bind:value={noteText}
            placeholder="Write a margin thought, quote, or reminder..."
          ></textarea>
          <button type="button" class="mp-submit" onclick={() => void pinNoteSlip()}>
            Pin Note Slip
          </button>
        </div>
      </div>
    {/if}

    {#if moreMenuOpen}
      <div class="mini-scrim" role="presentation" onclick={(e) => e.target === e.currentTarget && (moreMenuOpen = false)}>
        <div class="mini-popover more-pop" role="dialog" aria-label="Paper Tone & Page Options">
          <div class="mp-head">
            <strong>Paper Tone &amp; Page Options</strong>
            <button type="button" onclick={() => (moreMenuOpen = false)} aria-label="Close Options">×</button>
          </div>

          <span class="mp-kicker">PAPER TONE</span>
          <div class="paper-grid">
            {#each themeList as item (item.id)}
              <button
                type="button"
                class={['paper-opt', book.theme === item.id && 'selected']}
                onclick={() => onChangeTheme(item.id)}
              >
                <span class="paper-dot" style="background: {item.paperBase}; border-color: {item.vermilion};">{item.kanji.slice(0, 1)}</span>
                <span>{item.name}</span>
              </button>
            {/each}
          </div>

          <span class="mp-kicker">INK FONT</span>
          <div class="paper-grid">
            {#each INK_FONT_LIST as font (font.id)}
              <button
                type="button"
                class={['paper-opt', activeInkFont === font.id && 'selected']}
                onclick={() => selectInkFont(font.id)}
              >
                <span class="paper-dot font-dot" style="font-family: {font.brushStack};">{font.kanji}</span>
                <span style="font-family: {font.proseStack};">{font.name}</span>
              </button>
            {/each}
          </div>

          <span class="mp-kicker">PAGE RITUALS</span>
          <div class="ritual-actions">
            <button type="button" class="q-tool" onclick={toggleSecretFlap}>
              {currentEntry.sealed_flap !== null ? 'Remove Secret Note' : '封 Add Folded Secret Note'}
            </button>
            <div class="capsule-row">
              <span>時 Time Capsule:</span>
              <button type="button" class={['q-tool', capsuleDays === 7 && 'active']} onclick={() => (capsuleDays = 7)}>7d</button>
              <button type="button" class={['q-tool', capsuleDays === 30 && 'active']} onclick={() => (capsuleDays = 30)}>30d</button>
              <button type="button" class="q-tool active" onclick={sealTimeCapsule}>Seal</button>
            </div>
            <div class="burn-row">
              <label>
                <input type="checkbox" bind:checked={burnHardWipe} />
                <span>Wipe text</span>
              </label>
              <button
                type="button"
                class="q-tool danger"
                onclick={() => {
                  moreMenuOpen = false;
                  burnModalOpen = true;
                }}
              >
                火 Burn Entry
              </button>
            </div>
          </div>
        </div>
      </div>
    {/if}

    {#if lightboxAttachment && lightboxAttachment.blob_ref}
      <div class="mini-scrim" role="presentation" onclick={() => (lightboxAttachment = null)}>
        <div class="lightbox-card" role="dialog" aria-label="Photo Memory Lightbox">
          <img src={lightboxAttachment.blob_ref} alt={lightboxAttachment.title || 'Photo memory'} />
          <div class="lb-bar">
            <span>{lightboxAttachment.title || 'Photo Memory'}</span>
            <button type="button" onclick={() => (lightboxAttachment = null)}>Close ×</button>
          </div>
        </div>
      </div>
    {/if}

    {#if voicePopoverOpen}
      <div
        class="mini-scrim"
        role="presentation"
        onclick={(e) => {
          if (e.target === e.currentTarget) {
            if (recordingMic) void stopMicRecording();
            voicePopoverOpen = false;
          }
        }}
      >
        <div class="mini-popover" role="dialog" aria-label="Pin Voice Memo Slip">
          <div class="mp-head">
            <strong>Pin a Voice Memo Scroll Slip</strong>
            <button
              type="button"
              onclick={() => {
                if (recordingMic) void stopMicRecording();
                voicePopoverOpen = false;
              }}
              aria-label="Close Voice Slip"
            >
              ×
            </button>
          </div>
          <input
            type="text"
            class="voice-input"
            bind:value={voiceTitle}
            placeholder="Voice memo label (e.g. Late night courtyard rain)"
          />
          <div class="mp-row">
            <button
              type="button"
              class={['q-tool', recordingMic && 'danger']}
              onclick={() => void toggleMicRecording()}
            >
              {recordingMic ? '■ Stop Mic' : '● Record Mic'}
            </button>
            <span>
              {recordedAudioUrl ? 'Audio Ready · ' : ''}{formatVoiceDur(voiceSeconds * 1000)}
            </span>
          </div>
          {#if micError}
            <small class="mic-hint">{micError}</small>
          {/if}
          {#if !recordingMic && !recordedAudioUrl}
            <div class="mp-row">
              <span>Quick length:</span>
              <input type="range" min="5" max="59" bind:value={voiceSeconds} />
            </div>
          {/if}
          <button type="button" class="mp-submit" onclick={() => void pinVoiceMemo()}>
            Pin Voice Memo Slip
          </button>
        </div>
      </div>
    {/if}

    {#if plateLightboxOpen}
      <div class="mini-scrim" role="presentation" onclick={() => (plateLightboxOpen = false)}>
        <div class="lightbox-card plate-lb" role="dialog" aria-label="Full Edo ASCII Plate">
          <img src={activeArt.coverAsciiUrl} alt={activeArt.title} />
          <div class="lb-bar">
            <span>{activeArt.kanji} · {activeArt.title} — {activeArt.artist}</span>
            <button type="button" onclick={() => (plateLightboxOpen = false)}>Close ×</button>
          </div>
        </div>
      </div>
    {/if}

    <BurnRitualModal
      open={burnModalOpen}
      entryTitle={currentEntry.title}
      hardWipe={burnHardWipe}
      onClose={() => (burnModalOpen = false)}
      onConfirmBurn={(wipe) => onBurnEntry(currentEntry.id, wipe)}
    />

    <RibbonIndexPopup
      open={indexOpen}
      spreads={bundles}
      {currentIndex}
      onClose={() => (indexOpen = false)}
      {onSelectIndex}
      onNewSpread={() => void onNewSpread()}
      {onSearch}
    />
  </div>
{/if}

<style>
  .hidden-file-input { display: none; }

  .hd2d-spread-stage {
    position: relative;
    width: 100%;
    height: 100%;
    padding: 16px 22px 20px;
    display: grid;
    place-items: center;
    perspective: 1850px;
  }

  .hd2d-open-book {
    position: relative;
    width: min(1120px, 95vw);
    height: min(730px, 93vh);
    display: flex;
    align-items: stretch;
    background: var(--board-col);
    padding: 8px 15px 11px;
    border: 2.5px solid #16110e;
    box-shadow:
      inset 2px 2px 0 rgba(255, 236, 198, 0.2),
      inset -3px -3px 0 rgba(10, 6, 4, 0.45),
      0 26px 56px rgba(14, 9, 5, 0.48);
    transition: transform 0.16s ease-out;
  }

  .spread-diorama-shadow {
    position: absolute;
    inset: 16px -12px -22px;
    background: radial-gradient(ellipse at 50% 60%, rgba(14, 9, 5, 0.46), transparent 76%);
    pointer-events: none;
    z-index: -1;
  }

  .board-corner {
    position: absolute;
    width: 24px;
    height: 24px;
    background: linear-gradient(135deg, #d8b267, #967238 62%, #634820);
    border: 2px solid #16110e;
    z-index: 1;
    pointer-events: none;
  }

  .board-corner.tl { top: -2px; left: -2px; clip-path: polygon(0 0, 100% 0, 60% 100%, 0 100%); }
  .board-corner.tr { top: -2px; right: -2px; clip-path: polygon(0 0, 100% 0, 100% 100%, 40% 100%); }
  .board-corner.bl { bottom: -2px; left: -2px; clip-path: polygon(0 0, 60% 0, 100% 100%, 0 100%); }
  .board-corner.br { bottom: -2px; right: -2px; clip-path: polygon(40% 0, 100% 0, 100% 100%, 0 100%); }

  .leaf-stack {
    width: 12px;
    background: repeating-linear-gradient(
      90deg,
      var(--page-stack) 0px,
      var(--page-stack) 2px,
      rgba(50, 34, 18, 0.26) 3px
    );
    border-top: 1.5px solid #1a120d;
    border-bottom: 1.5px solid #1a120d;
    z-index: 2;
  }

  .leaf-stack.left { border-left: 2px solid #1a120d; }
  .leaf-stack.right { border-right: 2px solid #1a120d; }

  .paper-spread {
    position: relative;
    flex: 1;
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    background-color: var(--paper-base);
    background-image:
      linear-gradient(90deg, rgba(46, 32, 18, 0.1) 0%, transparent 4%, transparent 46%, rgba(30, 18, 10, 0.18) 50%, transparent 54%, transparent 96%, rgba(46, 32, 18, 0.1) 100%),
      linear-gradient(0deg, var(--paper-tint), var(--paper-tint)),
      url('/assets/materials/soft_washi_albedo.jpg');
    background-size: 100% 100%, 100% 100%, cover;
    color: var(--ink-primary);
    border-top: 1.5px solid #1a120d;
    border-bottom: 1.5px solid #1a120d;
    box-shadow: inset 0 0 26px rgba(48, 32, 16, 0.16);
    overflow: hidden;
    z-index: 3;
  }

  .top-whisper-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 18px 2px;
    min-height: 30px;
  }

  .tw-left, .tw-right { display: flex; align-items: center; gap: 6px; }
  .tw-dot { color: var(--ink-mist); font-size: 0.72rem; }

  .whisper-link {
    background: none;
    border: none;
    padding: 2px 4px;
    color: var(--ink-muted);
    font-family: var(--font-brush);
    font-size: 0.74rem;
    cursor: pointer;
  }

  .whisper-link:hover { color: var(--vermilion); }

  .ribbon-bookmark {
    background: #a83226;
    color: #faf0dc;
    border: 1.5px solid #17110d;
    border-top: none;
    padding: 3px 12px 5px;
    margin-top: -10px;
    display: flex;
    align-items: center;
    gap: 6px;
    font-family: var(--font-brush);
    font-size: 0.78rem;
    cursor: pointer;
    box-shadow: 2px 3px 0 rgba(16, 8, 5, 0.34);
    transition: transform 0.14s ease;
  }

  .ribbon-bookmark small { font-family: var(--font-serif); font-size: 0.62rem; }
  .ribbon-bookmark:hover { transform: translateY(2px); }

  .save-badge { font-family: var(--font-mono); font-size: 0.56rem; color: var(--ink-mist); margin-right: 3px; }

  .mini-ctrl {
    width: 22px;
    height: 22px;
    border: 1.5px solid rgba(36, 24, 16, 0.38);
    background: rgba(255, 250, 240, 0.62);
    color: var(--ink-primary);
    font-size: 0.68rem;
    display: grid;
    place-items: center;
    cursor: pointer;
  }

  .mini-ctrl.drag { cursor: grab; }
  .mini-ctrl.close:hover { background: var(--vermilion); color: #fff; border-color: #17110d; }

  .double-page-grid {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: 1fr 22px 1fr;
    padding: 4px 16px 12px;
  }

  .folio-page {
    min-width: 0;
    min-height: 0;
    padding: 6px 16px 4px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    overflow: hidden;
  }

  .folio-page.drop-highlight { outline: 2px dashed var(--vermilion); outline-offset: -4px; }

  .spine-gutter {
    background: linear-gradient(
      90deg,
      rgba(44, 30, 18, 0) 0%,
      rgba(36, 22, 12, 0.18) 45%,
      rgba(18, 10, 5, 0.32) 50%,
      rgba(36, 22, 12, 0.16) 55%,
      rgba(44, 30, 18, 0) 100%
    );
  }

  .folio-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .date-tag { display: flex; align-items: center; gap: 8px; }

  .date-kanji {
    width: 26px;
    height: 26px;
    border: 1.8px solid var(--ink-primary);
    display: grid;
    place-items: center;
    font-family: var(--font-brush);
    font-size: 0.96rem;
    box-shadow: 2px 2px 0 rgba(20, 14, 10, 0.16);
  }

  .date-kanji.truth { border-color: var(--vermilion); color: var(--vermilion); }
  .date-tag time, .date-tag strong { display: block; font-family: var(--font-brush); font-size: 1rem; font-weight: 400; }
  .date-tag small { display: block; font-family: var(--font-mono); font-size: 0.56rem; letter-spacing: 0.1em; color: var(--ink-muted); }

  .art-swap-chip {
    background: rgba(20, 16, 24, 0.08);
    border: 1.5px solid rgba(36, 26, 18, 0.36);
    padding: 3px 8px;
    font-family: var(--font-mono);
    font-size: 0.62rem;
    color: var(--ink-primary);
    cursor: pointer;
  }

  .art-swap-chip:hover { border-color: var(--vermilion); color: var(--vermilion); }

  /* Recessed Shiori High-Render Colored ASCII Edo Masterpiece Banner */
  .ascii-banner-plate {
    position: relative;
    appearance: none;
    background: #121018;
    border: 2px solid #16110e;
    outline: 1px solid rgba(224, 184, 114, 0.48);
    outline-offset: -4px;
    padding: 0;
    height: 158px;
    flex-shrink: 0;
    overflow: hidden;
    cursor: pointer;
    box-shadow: 3px 3px 0 rgba(18, 12, 8, 0.32);
    transition: transform 0.15s ease;
  }

  .ascii-banner-plate:hover { transform: translateY(-1px); }

  .ascii-banner-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .banner-credit {
    position: absolute;
    right: 6px;
    bottom: 6px;
    background: rgba(16, 14, 20, 0.86);
    border: 1px solid rgba(224, 184, 114, 0.48);
    color: #e8d2a4;
    padding: 2px 7px;
    font-family: var(--font-mono);
    font-size: 0.56rem;
    letter-spacing: 0.04em;
  }

  .entry-title-in {
    flex: 0 0 auto;
    width: 100%;
    border: none;
    border-bottom: 1.5px dashed rgba(56, 40, 26, 0.28);
    padding: 2px 0 4px;
    background: transparent;
    color: var(--ink-primary);
    font-family: var(--font-brush);
    font-size: 1.3rem;
    outline: none;
    user-select: text;
  }

  /* Crisp Eastward x Okami Everyday Mood Bar (Hand-Inked Kanji Chops — Zero Stickers!) */
  .everyday-mood-bar {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 5px;
    padding: 3px 0 8px;
    border-bottom: 1.5px dashed rgba(56, 40, 26, 0.24);
  }

  .mood-chop-btn {
    background: rgba(255, 250, 240, 0.5);
    border: 1.5px solid rgba(36, 26, 18, 0.28);
    padding: 5px 2px 4px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    cursor: pointer;
    color: var(--ink-muted);
    box-shadow: 2px 2px 0 rgba(20, 14, 10, 0.14);
    transition: transform 0.12s ease, border-color 0.12s ease;
  }

  .mood-chop-btn:hover {
    transform: translate(-1px, -1px);
    border-color: var(--mood-swatch);
    color: var(--ink-primary);
  }

  .mood-chop-btn.selected {
    background: var(--mood-swatch);
    border-color: #16110e;
    color: #fbf3e2;
    box-shadow: 2px 2px 0 #16110e;
  }

  .mood-kanji-seal {
    width: 26px;
    height: 26px;
    border: 1.5px solid var(--mood-swatch);
    color: var(--mood-swatch);
    background: rgba(255, 251, 242, 0.72);
    font-family: var(--font-brush);
    font-size: 0.98rem;
    display: grid;
    place-items: center;
  }

  .mood-chop-btn.selected .mood-kanji-seal {
    border-color: rgba(255, 244, 222, 0.72);
    background: rgba(16, 12, 10, 0.22);
    color: #fff8ea;
  }

  .mood-word {
    font-family: var(--font-mono);
    font-size: 0.54rem;
    font-weight: 600;
    white-space: nowrap;
  }

  .context-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .ctx-chip {
    background: transparent;
    border: 1.5px solid rgba(46, 34, 22, 0.26);
    padding: 2px 7px;
    font-family: var(--font-mono);
    font-size: 0.56rem;
    color: var(--ink-muted);
    cursor: pointer;
  }

  .ctx-chip.on {
    background: #1f1712;
    border-color: #16110e;
    color: #f6ebd6;
  }

  .page-scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-right: 4px;
  }

  .washi-prose {
    width: 100%;
    min-height: 150px;
    flex: 1;
    resize: none;
    border: none;
    outline: none;
    background-color: transparent;
    background-image: repeating-linear-gradient(
      to bottom,
      transparent 0px,
      transparent 27px,
      var(--paper-rule) 28px
    );
    color: var(--ink-primary);
    font-family: var(--font-serif);
    font-size: 0.9rem;
    line-height: 28px;
    user-select: text;
  }

  .washi-prose.with-media {
    flex: 0 0 auto;
    min-height: 112px;
    height: 112px;
  }

  .washi-prose.right-prose { min-height: 195px; }

  .photo-gallery {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: flex-start;
  }

  .notes-stack { display: flex; flex-direction: column; gap: 6px; }

  .washi-note {
    position: relative;
    padding: 7px 24px 7px 10px;
    border: 1.5px solid #2b2017;
    border-left: 4px solid var(--vermilion);
    font-size: 0.78rem;
  }

  .washi-note.ochre { background: rgba(235, 215, 173, 0.72); }
  .washi-note.blush { background: rgba(235, 200, 198, 0.72); }
  .washi-note.sage { background: rgba(196, 214, 198, 0.72); border-left-color: #4b6e57; }
  .washi-note.indigo { background: rgba(196, 208, 224, 0.72); border-left-color: #2f4b6e; }
  .washi-note p { margin: 0; line-height: 1.4; }
  .note-rm { position: absolute; top: 3px; right: 5px; background: none; border: none; color: inherit; cursor: pointer; }

  .secret-crease {
    border: 1.5px dashed rgba(168, 50, 38, 0.48);
    padding: 5px 8px;
    background: rgba(168, 50, 38, 0.05);
  }

  .crease-toggle {
    background: none;
    border: none;
    color: var(--vermilion);
    font-family: var(--font-brush);
    font-size: 0.76rem;
    cursor: pointer;
    padding: 0;
  }

  .crease-textarea {
    margin-top: 4px;
    width: 100%;
    border: 1.5px solid rgba(56, 40, 26, 0.28);
    background: rgba(255, 252, 246, 0.76);
    padding: 5px 7px;
    font-family: var(--font-serif);
    font-size: 0.8rem;
    color: var(--ink-primary);
    resize: none;
    user-select: text;
  }

  .sealed-state {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    color: var(--ink-muted);
    font-family: var(--font-brush);
  }

  .sealed-state span { font-size: 2rem; color: var(--vermilion); }

  .folio-bottom {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-top: 6px;
    border-top: 1px solid rgba(56, 40, 26, 0.16);
  }

  .quiet-tools, .foot-nav-right { display: flex; align-items: center; gap: 6px; }

  .q-tool {
    background: rgba(255, 250, 240, 0.68);
    border: 1.5px solid #2b1f16;
    padding: 3px 9px;
    font-family: var(--font-brush);
    font-size: 0.74rem;
    color: var(--ink-primary);
    cursor: pointer;
    box-shadow: 2px 2px 0 rgba(20, 14, 10, 0.16);
  }

  .q-tool:hover, .q-tool.active { background: #1f1712; color: #f6ebd6; border-color: #16110e; }
  .q-tool.danger { border-color: #a83226; color: #a83226; }
  .q-tool.danger:hover { background: #a83226; color: #fff; }

  .turn-btn {
    background: none;
    border: none;
    font-family: var(--font-brush);
    font-size: 0.78rem;
    color: var(--ink-primary);
    cursor: pointer;
    padding: 2px 4px;
  }

  .turn-btn:hover:not(:disabled) { color: var(--vermilion); }
  .turn-btn:disabled { opacity: 0.34; cursor: default; }

  .leaf-num, .leaf-count { font-family: var(--font-mono); font-size: 0.62rem; color: var(--ink-muted); }

  .turn-leaf-anim {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 50%;
    pointer-events: none;
    z-index: 20;
    background: linear-gradient(90deg, rgba(244, 236, 218, 0.94), rgba(226, 212, 186, 0.88));
    box-shadow: 0 0 28px rgba(24, 15, 8, 0.34);
  }

  .turn-leaf-anim.next {
    right: 0;
    transform-origin: left center;
    animation: turnNext 0.25s ease-in-out forwards;
  }

  .turn-leaf-anim.prev {
    left: 0;
    transform-origin: right center;
    animation: turnPrev 0.25s ease-in-out forwards;
  }

  @keyframes turnNext {
    from { transform: rotateY(0deg); opacity: 0.9; }
    to { transform: rotateY(-165deg); opacity: 0; }
  }

  @keyframes turnPrev {
    from { transform: rotateY(0deg); opacity: 0.9; }
    to { transform: rotateY(165deg); opacity: 0; }
  }

  .mini-scrim {
    position: fixed;
    inset: 0;
    z-index: 50;
    background: rgba(14, 10, 14, 0.42);
    display: grid;
    place-items: center;
    padding: 20px;
  }

  .mini-popover {
    width: min(410px, 90vw);
    background-color: #f4ecdc;
    background-image: url('/assets/materials/soft_washi_albedo.jpg');
    background-size: cover;
    border: 2px solid #17120e;
    padding: 14px 16px;
    box-shadow: 6px 6px 0 rgba(14, 9, 6, 0.42);
    color: #211913;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .mini-popover.art-pop {
    width: min(580px, 92vw);
    background: #17141d;
    background-image: none;
    border: 2.5px solid #0f0c14;
    outline: 1.5px solid rgba(224, 184, 114, 0.52);
    outline-offset: -4px;
    color: #f5ead4;
  }

  .mini-popover.more-pop { width: min(440px, 92vw); }

  .mp-head { display: flex; justify-content: space-between; align-items: center; }
  .mp-head strong { font-family: var(--font-brush); font-size: 0.96rem; font-weight: 400; }
  .art-pop .mp-head strong { color: #f2d9a4; }
  .mp-head button { width: 24px; height: 24px; background: none; border: 1.5px solid currentColor; color: inherit; cursor: pointer; }

  .mp-art-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; }

  .mp-art-btn {
    background: #110f16;
    border: 1.5px solid rgba(224, 184, 114, 0.28);
    padding: 4px;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 3px;
    cursor: pointer;
    color: #f5ead4;
    text-align: left;
  }

  .mp-art-btn img { width: 100%; height: 60px; object-fit: cover; display: block; }
  .mp-art-title { font-family: var(--font-serif); font-size: 0.62rem; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mp-art-btn small { font-family: var(--font-mono); font-size: 0.5rem; color: #c2b090; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mp-art-btn.selected { border-color: #d65a4f; box-shadow: 0 0 0 1px #d65a4f; }

  .mp-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
  .swatch-group, .side-group { display: flex; gap: 5px; }

  .sw {
    border: 1.5px solid rgba(40, 28, 18, 0.32);
    padding: 3px 7px;
    font-size: 0.66rem;
    cursor: pointer;
    text-transform: capitalize;
  }

  .sw.ochre { background: #ebd7ad; }
  .sw.blush { background: #ebc8c6; }
  .sw.sage { background: #c4d6c6; }
  .sw.indigo { background: #c4d0e0; }
  .sw.on { border-color: #17120e; font-weight: 700; }

  .mini-popover textarea {
    width: 100%;
    border: 1.5px solid #2b1f16;
    background: rgba(255, 252, 245, 0.88);
    padding: 7px 9px;
    font-family: var(--font-serif);
    font-size: 0.82rem;
    color: #211913;
    resize: none;
    user-select: text;
  }

  .mp-submit {
    align-self: flex-end;
    background: #1f1712;
    color: #f6ebd6;
    border: 1.5px solid #140e0a;
    padding: 6px 14px;
    font-family: var(--font-brush);
    font-size: 0.82rem;
    cursor: pointer;
  }

  .mp-submit:hover { background: #a83226; }

  .mp-kicker { font-family: var(--font-pixel); font-size: 0.52rem; letter-spacing: 0.1em; color: #6e5a46; }
  .paper-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
  .font-dot { background: #f8f0df; border-color: #2b1f16; color: #1c1510; }

  .paper-opt {
    display: flex;
    align-items: center;
    gap: 8px;
    background: rgba(255, 251, 242, 0.78);
    border: 1.5px solid rgba(40, 28, 18, 0.28);
    padding: 6px 8px;
    cursor: pointer;
    font-family: var(--font-serif);
    font-size: 0.76rem;
    color: #211913;
  }

  .paper-opt.selected { border-color: #a83226; background: rgba(168, 50, 38, 0.08); }

  .paper-dot {
    width: 24px;
    height: 24px;
    border: 1.5px solid;
    display: grid;
    place-items: center;
    font-family: var(--font-brush);
    font-size: 0.8rem;
  }

  .ritual-actions { display: flex; flex-direction: column; gap: 8px; }
  .capsule-row, .burn-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 0.76rem; }
  .burn-row label { display: flex; align-items: center; gap: 5px; }

  .voice-stack {
    display: flex;
    flex-direction: column;
    gap: 7px;
    margin: 8px 0;
  }

  .voice-slip {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 7px 10px;
    background: #ece2cc;
    border: 1.4px solid #18120e;
    border-left: 3.5px solid #23394d;
    color: #18120e;
  }

  .voice-play {
    width: 24px;
    height: 24px;
    border: 1px solid #18120e;
    background: #23394d;
    color: #f6efe0;
    font-size: 0.68rem;
    cursor: pointer;
    flex-shrink: 0;
  }

  .voice-body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .voice-body strong {
    font-size: 0.76rem;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .voice-bars {
    display: flex;
    align-items: flex-end;
    gap: 3px;
    height: 15px;
  }

  .voice-bars i {
    display: block;
    width: 3px;
    background: #23394d;
    transition: background 0.15s ease;
  }

  .voice-slip.playing .voice-bars i {
    background: #b53b2b;
  }

  .voice-slip small {
    font-family: var(--font-pixel);
    font-size: 0.56rem;
    color: #5b4f42;
  }

  .voice-input {
    width: 100%;
    border: 1.4px solid #18120e;
    background: #fffdf8;
    padding: 7px 9px;
    font-family: inherit;
    font-size: 0.82rem;
    color: #18120e;
    margin-bottom: 8px;
  }

  .mic-hint {
    display: block;
    font-size: 0.7rem;
    color: #a83226;
    margin: 4px 0 6px;
  }

  .lightbox-card {
    max-width: 86vw;
    max-height: 86vh;
    background: #17141d;
    border: 2.5px solid #0e0b12;
    outline: 1.5px solid rgba(224, 184, 114, 0.5);
    outline-offset: -4px;
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
  }

  .lightbox-card img { max-width: 80vw; max-height: 74vh; object-fit: contain; display: block; }
  .lb-bar { display: flex; justify-content: space-between; align-items: center; color: #f4e8d2; font-family: var(--font-mono); font-size: 0.74rem; }
  .lb-bar button { background: #a83226; color: #fff; border: 1.5px solid #140e0a; padding: 3px 10px; cursor: pointer; }
</style>
