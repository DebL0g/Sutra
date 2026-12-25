<script lang="ts">
  /**
   * Rough, Old, Burnt-Up Unpolished Edo Fukurotoji Open Book — ONLY the book as our UI!
   *
   * - ZERO top bar, ZERO bottom toolbar, ZERO outside boxes, ZERO pixel art, ZERO cartoon SVGs!
   * - Every tool (朱 Stamps, 貼 Photo/Slip/Voice/Brush/Rituals, 目 Index, 探 Search, 墨 Ink Gallery, 架 Books)
   *   is a torn paper slip tucked physically into the book's right edge and turns directly onto the burnt Washi leaves!
   * - 100% Heavy High-Render ASCII art: WebGL2 Braille 8× / Directional ASCII / 漢字 Wash +
   *   etched Heavy Braille-ASCII Woodblock Emotion Stamps straight onto the scorched paper!
   */

  import { onDestroy } from 'svelte';
  import {
    closeWindow,
    convertPhotoToAscii,
    minimizeWindow,
    startDragWindow,
    type AddAttachmentRequest,
    type AsciiPhotoStyle,
    type Book,
    type BookTheme,
    type EmotionKind,
    type SearchHit,
    type SpreadBundle,
    type SpreadEntry,
    type SpreadSide,
    type SumiSceneKind,
  } from '../lib/bridge';
  import {
    isSoundEnabled,
    playHankoStampSound,
    playPaperTurnSound,
    setSoundEnabled,
  } from '../lib/edoAudio';
  import {
    EDO_FEELING_STAMPS,
    intensityToPetals,
    petalsToIntensity,
    stampForEmotion,
  } from '../lib/edoStamps';
  import type { AsciiRenderMode } from '../lib/gpuAsciiEngine';
  import { BOOK_THEMES, COVER_FABRICS, SCENE_CATALOG, themeCssVars } from '../lib/themes';
  import HankoSeal from './HankoSeal.svelte';
  import PageCurlCanvas from './PageCurlCanvas.svelte';
  import SumiAsciiCanvas from './SumiAsciiCanvas.svelte';

  type BookSlip = 'spread' | 'stamps' | 'etch' | 'index' | 'search' | 'theme';

  interface Props {
    book: Book;
    spreads: SpreadBundle[];
    currentIndex: number;
    asciiMode: AsciiRenderMode;
    saveStatus: 'saved' | 'saving' | 'dirty';
    onChangeAsciiMode: (mode: AsciiRenderMode) => void;
    onSelectIndex: (index: number) => void;
    onUpdateEntry: (updated: SpreadEntry) => void;
    onNewSpread: () => void;
    onToggleBookmark: (entryId: string, bookmarked: boolean) => void;
    onAddAttachment: (req: AddAttachmentRequest) => Promise<void>;
    onDeleteAttachment: (attachmentId: string) => Promise<void>;
    onBurnEntry: (entryId: string, hardWipe: boolean) => Promise<void>;
    onSearch: (query: string) => Promise<SearchHit[]>;
    onChangeTheme: (theme: BookTheme) => void;
    onCloseCover: () => void;
    onOpenShelf: () => void;
  }

  let {
    book,
    spreads,
    currentIndex,
    asciiMode,
    saveStatus,
    onChangeAsciiMode,
    onSelectIndex,
    onUpdateEntry,
    onNewSpread,
    onToggleBookmark,
    onAddAttachment,
    onDeleteAttachment,
    onBurnEntry,
    onSearch,
    onChangeTheme,
    onCloseCover,
    onOpenShelf,
  }: Props = $props();

  let activeTab = $state<BookSlip>('spread');
  let flapOpen = $state(false);
  let soundOn = $state(isSoundEnabled());
  let searchQuery = $state('');
  let searchHits = $state<SearchHit[]>([]);
  let searching = $state(false);
  let previewScene = $state<SumiSceneKind>('bamboo_rain');
  let dragOverSide = $state<SpreadSide | null>(null);

  // In-book Stamp & Inkstone state (lives on the 朱 Stamps leaf!)
  let dippingShuniku = $state(false);
  let customEmotionLabel = $state('');
  let customHanko = $state('');
  let tagInput = $state('');

  // In-book Etch & Ritual state (lives on the 貼 Etch leaf!)
  let etchTool = $state<'photo' | 'fusen' | 'voice' | 'doodle'>('photo');
  let targetSide = $state<SpreadSide>('left_day');
  let photoStyle = $state<AsciiPhotoStyle>('braille_ultra');
  let photoContrast = $state(3);
  let photoCaption = $state('');
  let photoPreviewText = $state('');
  let photoConverting = $state(false);
  let lastPhotoBytes = $state<Uint8Array | null>(null);

  let fusenText = $state('');
  let fusenColor = $state<'ochre' | 'sage' | 'blush' | 'indigo'>('ochre');

  let recordingVoice = $state(false);
  let voiceTitle = $state('');
  let voiceBars = $state<number[]>([2, 5, 7, 3, 6, 4, 2, 5, 6, 3, 4]);
  let voiceMs = $state(0);
  let voiceTimer: ReturnType<typeof setInterval> | null = null;
  let mediaRecorder: MediaRecorder | null = null;

  let doodleCanvas: HTMLCanvasElement | undefined = $state();
  let doodleDrawing = false;
  let doodleInk = $state<'#1a130e' | '#9b291e' | '#24373c'>('#1a130e');
  let doodleTitle = $state('');

  let capsuleDays = $state(7);
  let burnHardWipe = $state(true);

  const HANKO_PRESETS = [
    { glyph: '静', caption: 'Stillness' },
    { glyph: '心', caption: 'Heart' },
    { glyph: '灯', caption: 'Lantern' },
    { glyph: '夢', caption: 'Dream' },
    { glyph: '花', caption: 'Blossom' },
    { glyph: '風', caption: 'Wind' },
    { glyph: '月', caption: 'Moon' },
    { glyph: '雨', caption: 'Rain' },
  ];

  // 60fps Curved Page-Curl Physics (Click + Interactive Drag-to-Peel)
  let curlDirection = $state<'next' | 'prev' | null>(null);
  let curlProgress = $state(0);
  let draggingCurl = $state(false);
  let curlRaf = 0;
  let spreadFrameEl: HTMLDivElement | undefined = $state();

  const palette = $derived(BOOK_THEMES[book.theme]);
  const fabric = $derived(COVER_FABRICS[book.cover_fabric]);
  const currentBundle = $derived(spreads[currentIndex] ?? null);
  const currentEntry = $derived(currentBundle?.entry ?? null);
  const currentSummary = $derived(currentBundle?.emotion_summary ?? null);
  const activeScene = $derived<SumiSceneKind>(currentSummary?.scene ?? 'mist_mountains');
  const activeSceneMeta = $derived(SCENE_CATALOG[activeScene]);
  const leftAttachments = $derived(
    (currentBundle?.attachments ?? []).filter((a) => a.side === 'left_day'),
  );
  const rightAttachments = $derived(
    (currentBundle?.attachments ?? []).filter((a) => a.side === 'right_truth'),
  );
  const canGoPrev = $derived(currentIndex > 0);
  const canGoNext = $derived(currentIndex < spreads.length - 1);
  const isTurning = $derived(curlDirection !== null && curlProgress > 0.001 && curlProgress < 0.999);

  const stampedEmotions = $derived(
    (currentEntry?.emotions ?? []).map((emo, idx) => ({
      emo,
      idx,
      meta: stampForEmotion(emo.kind),
    })),
  );

  const stampCatalogBlocks = $derived(
    EDO_FEELING_STAMPS.map((item) => {
      const activeIdx = (currentEntry?.emotions ?? []).findIndex((e) => e.kind === item.emotion);
      return {
        item,
        activeIdx,
        activeEmo: activeIdx >= 0 && currentEntry ? currentEntry.emotions[activeIdx] : null,
      };
    }),
  );

  const themeList = Object.values(BOOK_THEMES);
  const sceneList = Object.values(SCENE_CATALOG);

  const isTimeCapsuleLocked = $derived.by(() => {
    const unlockAt = currentEntry?.time_capsule_unlock_at;
    if (!unlockAt) return false;
    return Date.parse(unlockAt) > Date.now();
  });

  function patchEntry(patch: Partial<SpreadEntry>) {
    if (!currentEntry) return;
    onUpdateEntry({ ...currentEntry, ...patch });
  }

  function dipShuniku() {
    dippingShuniku = true;
    playHankoStampSound();
    setTimeout(() => {
      dippingShuniku = false;
    }, 240);
  }

  function toggleEmotionStamp(kind: EmotionKind) {
    if (!currentEntry) return;
    dipShuniku();
    const exists = currentEntry.emotions.findIndex((e) => e.kind === kind);
    if (exists >= 0) {
      patchEntry({ emotions: currentEntry.emotions.filter((_, idx) => idx !== exists) });
    } else {
      patchEntry({ emotions: [...currentEntry.emotions, { kind, label: null, intensity: 80 }] });
    }
  }

  function setEmotionPetals(idx: number, petals: number) {
    if (!currentEntry) return;
    playHankoStampSound();
    const next = currentEntry.emotions.map((e, i) =>
      i === idx ? { ...e, intensity: petalsToIntensity(petals) } : e,
    );
    patchEntry({ emotions: next });
  }

  function removeEmotionStamp(idx: number) {
    if (!currentEntry) return;
    playPaperTurnSound();
    patchEntry({ emotions: currentEntry.emotions.filter((_, i) => i !== idx) });
  }

  function addCustomNuance() {
    const trimmed = customEmotionLabel.trim();
    if (!trimmed || !currentEntry) return;
    dipShuniku();
    patchEntry({
      emotions: [...currentEntry.emotions, { kind: 'custom', label: trimmed, intensity: 80 }],
    });
    customEmotionLabel = '';
  }

  function stampHanko(glyph: string, caption: string) {
    dipShuniku();
    patchEntry({
      hanko_stamp: {
        glyph,
        caption,
        stamped_at: new Date().toISOString(),
      },
    });
  }

  function setVitalDrop(field: 'energy_level' | 'calm_level', drop: number) {
    playPaperTurnSound();
    patchEntry({ [field]: drop * 20 });
  }

  function addTag() {
    const clean = tagInput.trim().replace(/^#/, '');
    if (!clean || !currentEntry || currentEntry.tags.includes(clean)) return;
    patchEntry({ tags: [...currentEntry.tags, clean] });
    tagInput = '';
  }

  function removeTag(tag: string) {
    if (!currentEntry) return;
    patchEntry({ tags: currentEntry.tags.filter((t) => t !== tag) });
  }

  async function runPhotoConversion(bytes: Uint8Array) {
    photoConverting = true;
    try {
      const rendered = await convertPhotoToAscii(bytes, {
        width: 56,
        style: photoStyle,
        invert: false,
        contrast: 0.75 + photoContrast * 0.24,
        brightness: 0,
        edge_boost: 0.45,
        char_aspect: 0.5,
      });
      photoPreviewText = rendered.lines.join('\n');
    } finally {
      photoConverting = false;
    }
  }

  async function handlePhotoFileChange(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    photoCaption = file.name.replace(/\.[^.]+$/, '');
    const bytes = new Uint8Array(await file.arrayBuffer());
    lastPhotoBytes = bytes;
    await runPhotoConversion(bytes);
  }

  async function pastePhotoPolaroid() {
    if (!currentEntry || !photoPreviewText.trim()) return;
    playHankoStampSound();
    await onAddAttachment({
      entry_id: currentEntry.id,
      kind: 'photo_ascii_polaroid',
      side: targetSide,
      title: photoCaption.trim() || 'Etched Photo Print',
      ascii_payload: photoPreviewText,
    });
    photoPreviewText = '';
    photoCaption = '';
    lastPhotoBytes = null;
    activeTab = 'spread';
  }

  async function pinFusenSlip() {
    const trimmed = fusenText.trim();
    if (!trimmed || !currentEntry) return;
    playPaperTurnSound();
    await onAddAttachment({
      entry_id: currentEntry.id,
      kind: 'margin_note',
      side: targetSide,
      title: fusenColor,
      ascii_payload: trimmed,
    });
    fusenText = '';
    activeTab = 'spread';
  }

  function barsToAscii(bars: number[]): string {
    const glyphs = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'];
    return bars.map((b) => glyphs[Math.max(0, Math.min(7, b))] ?? '▃').join('');
  }

  async function startVoiceRecording() {
    if (recordingVoice) return;
    recordingVoice = true;
    voiceMs = 0;
    voiceBars = [];
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(stream);
        mediaRecorder.start();
      } catch {
        mediaRecorder = null;
      }
    }
    voiceTimer = setInterval(() => {
      voiceMs += 150;
      const amp = 1 + Math.floor(Math.abs(Math.sin(voiceMs * 0.012) * 5 + Math.random() * 3));
      voiceBars = [...voiceBars.slice(-26), Math.min(7, amp)];
    }, 150);
  }

  async function stopAndSaveVoice() {
    if (!recordingVoice || !currentEntry) return;
    recordingVoice = false;
    if (voiceTimer) {
      clearInterval(voiceTimer);
      voiceTimer = null;
    }
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.stop();
      mediaRecorder.stream.getTracks().forEach((t) => t.stop());
      mediaRecorder = null;
    }
    playHankoStampSound();
    await onAddAttachment({
      entry_id: currentEntry.id,
      kind: 'voice_memo',
      side: targetSide,
      title: voiceTitle.trim() || 'Spoken Thought',
      ascii_payload: barsToAscii(voiceBars.length > 0 ? voiceBars : [2, 4, 6, 5, 3, 2]),
      duration_ms: Math.max(1000, voiceMs),
    });
    voiceTitle = '';
    voiceMs = 0;
    activeTab = 'spread';
  }

  function doodleDown(e: PointerEvent) {
    if (!doodleCanvas) return;
    doodleDrawing = true;
    const ctx = doodleCanvas.getContext('2d');
    const rect = doodleCanvas.getBoundingClientRect();
    if (!ctx) return;
    ctx.strokeStyle = doodleInk;
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(
      ((e.clientX - rect.left) / rect.width) * doodleCanvas.width,
      ((e.clientY - rect.top) / rect.height) * doodleCanvas.height,
    );
  }

  function doodleMove(e: PointerEvent) {
    if (!doodleDrawing || !doodleCanvas) return;
    const ctx = doodleCanvas.getContext('2d');
    const rect = doodleCanvas.getBoundingClientRect();
    if (!ctx) return;
    ctx.lineTo(
      ((e.clientX - rect.left) / rect.width) * doodleCanvas.width,
      ((e.clientY - rect.top) / rect.height) * doodleCanvas.height,
    );
    ctx.stroke();
  }

  function doodleUp() {
    doodleDrawing = false;
  }

  function clearDoodle() {
    if (!doodleCanvas) return;
    doodleCanvas.getContext('2d')?.clearRect(0, 0, doodleCanvas.width, doodleCanvas.height);
  }

  async function saveDoodleToPage() {
    if (!doodleCanvas || !currentEntry) return;
    playHankoStampSound();
    await onAddAttachment({
      entry_id: currentEntry.id,
      kind: 'ink_doodle',
      side: targetSide,
      title: doodleTitle.trim() || 'Dry Brush Sketch',
      blob_ref: doodleCanvas.toDataURL('image/png'),
    });
    clearDoodle();
    doodleTitle = '';
    activeTab = 'spread';
  }

  function toggleSecretFlap() {
    if (!currentEntry) return;
    playPaperTurnSound();
    if (currentEntry.sealed_flap !== null) {
      patchEntry({ sealed_flap: null });
    } else {
      patchEntry({ sealed_flap: 'Folded beneath scorched Washi — never indexed in search.' });
    }
  }

  function sealTimeCapsule() {
    playHankoStampSound();
    const unlock = new Date(Date.now() + Math.max(1, capsuleDays) * 86_400_000).toISOString();
    patchEntry({ time_capsule_unlock_at: unlock });
    activeTab = 'spread';
  }

  function appendContinuationLeaf() {
    if (!currentEntry) return;
    playPaperTurnSound();
    patchEntry({
      extra_pages: [
        ...currentEntry.extra_pages,
        { page_number: currentEntry.extra_pages.length + 1, body: '' },
      ],
    });
    activeTab = 'spread';
  }

  function updateContinuationPage(idx: number, body: string) {
    if (!currentEntry) return;
    const next = currentEntry.extra_pages.map((p, i) => (i === idx ? { ...p, body } : p));
    patchEntry({ extra_pages: next });
  }

  function toggleSound() {
    soundOn = !soundOn;
    setSoundEnabled(soundOn);
    if (soundOn) playPaperTurnSound();
  }

  function stopCurlAnimation() {
    if (curlRaf) {
      cancelAnimationFrame(curlRaf);
      curlRaf = 0;
    }
  }

  function animateCurl(
    direction: 'next' | 'prev',
    from: number,
    to: number,
    durationMs: number,
    onDone?: () => void,
  ) {
    stopCurlAnimation();
    curlDirection = direction;
    let startMs = -1;
    let committed = false;

    const tick = (nowMs: number) => {
      if (startMs < 0) startMs = nowMs;
      const t = Math.min(1, (nowMs - startMs) / Math.max(1, durationMs));
      const eased = 1 - Math.pow(1 - t, 3);
      curlProgress = from + (to - from) * eased;

      if (to >= 1 && !committed && curlProgress >= 0.56) {
        committed = true;
        onDone?.();
      }

      if (t < 1) {
        curlRaf = requestAnimationFrame(tick);
      } else {
        if (to >= 1 && !committed) {
          committed = true;
          onDone?.();
        }
        curlDirection = null;
        curlProgress = 0;
        curlRaf = 0;
      }
    };
    curlRaf = requestAnimationFrame(tick);
  }

  function triggerFlip(direction: 'next' | 'prev') {
    if (curlDirection) return;
    if (direction === 'prev' && !canGoPrev) return;
    if (direction === 'next' && !canGoNext) return;
    flapOpen = false;
    playPaperTurnSound();
    const targetIdx = direction === 'prev' ? currentIndex - 1 : currentIndex + 1;
    animateCurl(direction, 0.02, 1, 420, () => {
      onSelectIndex(targetIdx);
    });
  }

  function startEdgeDrag(direction: 'next' | 'prev', event: PointerEvent) {
    if (direction === 'next' && !canGoNext) return;
    if (direction === 'prev' && !canGoPrev) return;
    stopCurlAnimation();
    draggingCurl = true;
    curlDirection = direction;
    curlProgress = 0.06;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  function moveEdgeDrag(event: PointerEvent) {
    if (!draggingCurl || !curlDirection || !spreadFrameEl) return;
    const rect = spreadFrameEl.getBoundingClientRect();
    const raw =
      curlDirection === 'next'
        ? (rect.right - event.clientX) / Math.max(1, rect.width)
        : (event.clientX - rect.left) / Math.max(1, rect.width);
    curlProgress = Math.max(0.03, Math.min(0.96, raw));
  }

  function endEdgeDrag() {
    if (!draggingCurl || !curlDirection) return;
    draggingCurl = false;
    const dir = curlDirection;
    const current = curlProgress;
    if (current > 0.32) {
      flapOpen = false;
      playPaperTurnSound();
      const targetIdx = dir === 'prev' ? currentIndex - 1 : currentIndex + 1;
      animateCurl(dir, current, 1, Math.max(160, (1 - current) * 360), () => {
        onSelectIndex(targetIdx);
      });
    } else {
      animateCurl(dir, current, 0, Math.max(120, current * 260));
    }
  }

  async function handleFileDrop(side: SpreadSide, event: DragEvent) {
    event.preventDefault();
    dragOverSide = null;
    if (!currentEntry) return;
    const file = event.dataTransfer?.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const rendered = await convertPhotoToAscii(bytes, {
      width: 56,
      style: 'braille_ultra',
      invert: false,
      contrast: 1.4,
      brightness: 0,
      edge_boost: 0.45,
      char_aspect: 0.5,
    });
    playHankoStampSound();
    await onAddAttachment({
      entry_id: currentEntry.id,
      kind: 'photo_ascii_polaroid',
      side,
      title: file.name.replace(/\.[^.]+$/, ''),
      ascii_payload: rendered.lines.join('\n'),
    });
  }

  async function runSearch() {
    searching = true;
    try {
      searchHits = await onSearch(searchQuery);
    } finally {
      searching = false;
    }
  }

  function jumpToEntry(entryId: string) {
    const idx = spreads.findIndex((b) => b.entry.id === entryId);
    if (idx >= 0) {
      onSelectIndex(idx);
      activeTab = 'spread';
    }
  }

  function handleKeydown(event: KeyboardEvent) {
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (activeTab !== 'spread') return;
    if (event.key === 'ArrowLeft') triggerFlip('prev');
    if (event.key === 'ArrowRight') triggerFlip('next');
  }

  function switchTab(next: BookSlip) {
    if (activeTab !== next) {
      playPaperTurnSound();
      activeTab = next;
    }
  }

  function toKanjiNumber(num: number): string {
    const digits = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
    return digits[num] ?? String(num);
  }

  const TALLY = ['一', '二', '三', '四', '五'];

  onDestroy(() => {
    stopCurlAnimation();
    if (voiceTimer) clearInterval(voiceTimer);
  });
</script>

<svelte:window onkeydown={handleKeydown} />

{#snippet fukurotojiCrease()}
  <div
    class="burnt-fold-crease"
    role="presentation"
    onpointerdown={() => void startDragWindow()}
    title="Drag spine to move book across desktop"
  >
    <div class="hanshin-tail top"></div>
    <span class="hanshin-title">{book.title}</span>
    <span class="hanshin-num">{currentIndex + 1}/{spreads.length}</span>
    <div class="hanshin-tail bottom"></div>
  </div>
{/snippet}

<!-- ONLY THE BURNT OLD EDO BOOK FLOATING ON DESKTOP — ZERO OUTSIDE BARS OR BOXES! -->
<div
  class="burnt-book-stage"
  style="
    {themeCssVars(palette)};
    --cover-base: {fabric.base};
  "
>
  <div class="burnt-open-book">
    <!-- Hanging Frayed Crimson Shiori Ribbon Bookmark -->
    {#if currentEntry}
      <button
        type="button"
        class={['shiori-ribbon', currentEntry.is_bookmarked && 'pinned']}
        onclick={() => onToggleBookmark(currentEntry.id, !currentEntry.is_bookmarked)}
        title={currentEntry.is_bookmarked ? 'Remove crimson ribbon' : 'Pin crimson ribbon'}
        aria-label="Toggle silk bookmark"
      >
        <span>{currentEntry.is_bookmarked ? '栞' : '·'}</span>
      </button>
    {/if}

    <!-- Left Fanned Singed Multi-Leaf Paper Stack -->
    <div class="fanned-burnt-pages left" aria-hidden="true"></div>

    <!-- Main Burnt Double-Page Fukurotoji Paper Spread -->
    <div class="burnt-spread-body" bind:this={spreadFrameEl}>
      <!-- Discreet Ink Marks Stamped Directly onto Upper Corners of the Paper Margin (Drag / Fold / Sound / Min / Close) -->
      <button
        type="button"
        class="margin-fold-mark"
        onclick={onCloseCover}
        title="Fold book closed"
      >
        ← Fold Cover
      </button>

      <div class="margin-win-marks" aria-label="Book controls">
        <span class="ink-save-state">
          {saveStatus === 'saving' ? 'Inking…' : saveStatus === 'dirty' ? 'Wet ink' : 'Dry ink'}
        </span>
        <button type="button" class="margin-dot" onclick={toggleSound} title="Toggle sound" aria-label="Toggle sound">
          {soundOn ? '♪' : '✕'}
        </button>
        <button
          type="button"
          class="margin-dot drag"
          onpointerdown={() => void startDragWindow()}
          title="Drag book"
          aria-label="Drag book"
        >
          ✥
        </button>
        <button type="button" class="margin-dot" onclick={() => void minimizeWindow()} aria-label="Minimize">−</button>
        <button type="button" class="margin-dot close" onclick={() => void closeWindow()} aria-label="Close">×</button>
      </div>

      {#if activeTab === 'spread' && currentEntry && currentSummary}
        <!-- LEFT PAGE: 昼 THE DAY -->
        <section
          class={['burnt-leaf left-leaf', dragOverSide === 'left_day' && 'drop-target']}
          aria-label="Left Page: The Day"
          ondragover={(e) => {
            e.preventDefault();
            dragOverSide = 'left_day';
          }}
          ondragleave={() => (dragOverSide = null)}
          ondrop={(e) => void handleFileDrop('left_day', e)}
        >
          <div class="kyokaku-burnt">
            <header class="folio-head">
              <div class="date-cluster">
                <span class="kanji-box">昼</span>
                <div>
                  <time class="folio-date">{currentEntry.entry_date}</time>
                  <span class="folio-sub">WHAT HAPPENED</span>
                </div>
              </div>

              <!-- Compact In-Page ASCII Mode Chop Switcher + Carved Hanko Seal -->
              <div class="head-right-cluster">
                <div class="inline-ascii-chops" role="group" aria-label="ASCII Render Mode">
                  <button type="button" class={['ascii-chop', asciiMode === 'braille' && 'active']} onclick={() => onChangeAsciiMode('braille')}>
                    Braille 8×
                  </button>
                  <button type="button" class={['ascii-chop', asciiMode === 'directional' && 'active']} onclick={() => onChangeAsciiMode('directional')}>
                    ASCII
                  </button>
                  <button type="button" class={['ascii-chop', asciiMode === 'kanji' && 'active']} onclick={() => onChangeAsciiMode('kanji')}>
                    漢字 Wash
                  </button>
                </div>
                {#if currentEntry.hanko_stamp}
                  <button
                    type="button"
                    class="hanko-tap"
                    onclick={() => switchTab('stamps')}
                    title="Open Stamp & Inkstone Leaf"
                  >
                    <HankoSeal glyph={currentEntry.hanko_stamp.glyph} size={36} />
                  </button>
                {/if}
              </div>
            </header>

            <!-- Heavy High-Render WebGL2 ASCII Woodblock Engraving -->
            <div class="sumi-art-box">
              <SumiAsciiCanvas
                scene={activeScene}
                theme={book.theme}
                mode={asciiMode}
                intensity={currentSummary.scene_intensity}
                densityScale={1.08}
                paused={isTurning}
                ariaLabel={`${activeSceneMeta.name} Sumi-e ASCII art`}
              />
              <span class="plate-caption">{activeSceneMeta.kanji} · {activeSceneMeta.name}</span>
            </div>

            {#if currentEntry.burned_at}
              <div class="ritual-ash-box">
                <span class="ash-kanji">灰</span>
                <p>This leaf was offered to the Impermanence Burn Ritual.</p>
              </div>
            {:else if isTimeCapsuleLocked}
              <div class="ritual-ash-box">
                <span class="ash-kanji">封</span>
                <p>Time Capsule sealed until {currentEntry.time_capsule_unlock_at?.slice(0, 10)}.</p>
              </div>
            {:else}
              <input
                type="text"
                class="brush-title-in"
                value={currentEntry.title}
                placeholder="Brush a title for this day…"
                oninput={(e) => patchEntry({ title: e.currentTarget.value })}
              />

              <div class="washi-scroll">
                <textarea
                  class="burnt-lines"
                  value={currentEntry.day_narrative}
                  placeholder="Write what happened today… Drag any photo directly onto this burnt page to etch it into heavy Sumi-ink ASCII."
                  oninput={(e) => patchEntry({ day_narrative: e.currentTarget.value })}
                ></textarea>

                {#if leftAttachments.length > 0}
                  <div class="placed-scraps">
                    {#each leftAttachments as att (att.id)}
                      {#if att.kind === 'photo_ascii_polaroid'}
                        <figure class="etched-polaroid">
                          <button type="button" class="rm-scrap" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                          <pre>{att.ascii_payload}</pre>
                          <figcaption>{att.title}</figcaption>
                        </figure>
                      {:else if att.kind === 'margin_note'}
                        <aside class={['torn-note', att.title || 'ochre']}>
                          <button type="button" class="rm-scrap" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                          <p>{att.ascii_payload}</p>
                        </aside>
                      {:else if att.kind === 'voice_memo'}
                        <div class="voice-scrap">
                          <span>♪ {att.title}</span>
                          <code>{att.ascii_payload}</code>
                          <small>{((att.duration_ms ?? 0) / 1000).toFixed(1)}s</small>
                          <button type="button" class="rm-scrap inline" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                        </div>
                      {:else if att.kind === 'ink_doodle' && att.blob_ref}
                        <figure class="sketch-scrap">
                          <button type="button" class="rm-scrap" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                          <img src={att.blob_ref} alt={att.title} />
                          <figcaption>{att.title}</figcaption>
                        </figure>
                      {/if}
                    {/each}
                  </div>
                {/if}

                {#each currentEntry.extra_pages as extra, idx (extra.page_number)}
                  <div class="overflow-scrap">
                    <span class="overflow-kicker">Overflow Leaf #{extra.page_number}</span>
                    <textarea
                      class="burnt-lines compact"
                      value={extra.body}
                      placeholder="Continue writing on this stitched overflow leaf…"
                      oninput={(e) => updateContinuationPage(idx, e.currentTarget.value)}
                    ></textarea>
                  </div>
                {/each}
              </div>
            {/if}

            <footer class="folio-foot">
              <button
                type="button"
                class="turn-link"
                disabled={!canGoPrev}
                onclick={() => triggerFlip('prev')}
                aria-label="Flip to previous spread"
              >
                ← Previous Folio
              </button>
              <span class="kanji-leaf">第{toKanjiNumber(currentIndex + 1)}葉</span>
            </footer>
          </div>

          {#if canGoPrev}
            <div
              class="peel-edge left"
              role="presentation"
              onpointerdown={(e) => startEdgeDrag('prev', e)}
              onpointermove={moveEdgeDrag}
              onpointerup={endEdgeDrag}
              onpointercancel={endEdgeDrag}
              title="Drag right to turn back"
            ></div>
          {/if}
        </section>

        {@render fukurotojiCrease()}

        <!-- RIGHT PAGE: 心 THE TRUTH (Heavy High-Render Braille-ASCII Woodblock Stamps + Reflection) -->
        <section
          class={['burnt-leaf right-leaf', dragOverSide === 'right_truth' && 'drop-target']}
          aria-label="Right Page: The Truth"
          ondragover={(e) => {
            e.preventDefault();
            dragOverSide = 'right_truth';
          }}
          ondragleave={() => (dragOverSide = null)}
          ondrop={(e) => void handleFileDrop('right_truth', e)}
        >
          <div class="kyokaku-burnt">
            <header class="folio-head">
              <div class="date-cluster">
                <span class="kanji-box truth">心</span>
                <div>
                  <strong class="truth-heading">How It Actually Felt</strong>
                  <span class="folio-sub">
                    ENERGY {currentEntry.energy_level ?? 50} · CALM {currentEntry.calm_level ?? 50}
                  </span>
                </div>
              </div>
              <button
                type="button"
                class="ink-stamp-trigger"
                onclick={() => switchTab('stamps')}
              >
                朱 Dip &amp; Stamp
              </button>
            </header>

            <!-- Etched Heavy High-Render Braille-ASCII Woodblock Stamps Straight on the Burnt Paper! -->
            <div class="ascii-stamps-band" aria-label="Stamped Braille-ASCII woodblock feelings">
              {#if stampedEmotions.length === 0}
                <button
                  type="button"
                  class="empty-etch-hint"
                  onclick={() => switchTab('stamps')}
                >
                  Turn to the <b>朱 Stamps</b> slip to etch heavy Braille-ASCII woodblock feelings onto this page…
                </button>
              {:else}
                {#each stampedEmotions as item (`${item.emo.kind}-${item.emo.label ?? ''}-${item.idx}`)}
                  <div class="etched-ascii-stamp" style="--tilt: {item.meta.tiltDeg}deg;">
                    <button
                      type="button"
                      class="rm-stamp"
                      onclick={() => removeEmotionStamp(item.idx)}
                      title="Lift stamp"
                      aria-label={`Remove ${item.emo.label ?? item.meta.label}`}
                    >
                      ×
                    </button>
                    <div class="stamp-braille-frame">
                      <pre class="stamp-braille-art">{item.meta.asciiArt}</pre>
                      <span class="stamp-red-chop">{item.meta.sealChar}</span>
                    </div>
                    <span class="stamp-word">{item.emo.label ?? item.meta.label}</span>
                    <div class="tally-row" aria-label={`${item.emo.label ?? item.meta.label} ink weight`}>
                      {#each [1, 2, 3, 4, 5] as p (p)}
                        <button
                          type="button"
                          class={['tally-mark', intensityToPetals(item.emo.intensity) >= p && 'lit']}
                          onclick={() => setEmotionPetals(item.idx, p)}
                          title={`${p * 20}%`}
                          aria-label={`${item.emo.label ?? item.meta.label} ${p * 20}%`}
                        >
                          {TALLY[p - 1]}
                        </button>
                      {/each}
                    </div>
                  </div>
                {/each}
              {/if}
            </div>

            {#if !currentEntry.burned_at && !isTimeCapsuleLocked}
              <div class="washi-scroll">
                <textarea
                  class="burnt-lines truth-lines"
                  value={currentEntry.truth_narrative}
                  placeholder="Write what stayed beneath the ash and silence…"
                  oninput={(e) => patchEntry({ truth_narrative: e.currentTarget.value })}
                ></textarea>

                {#if rightAttachments.length > 0}
                  <div class="placed-scraps">
                    {#each rightAttachments as att (att.id)}
                      {#if att.kind === 'photo_ascii_polaroid'}
                        <figure class="etched-polaroid">
                          <button type="button" class="rm-scrap" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                          <pre>{att.ascii_payload}</pre>
                          <figcaption>{att.title}</figcaption>
                        </figure>
                      {:else if att.kind === 'margin_note'}
                        <aside class={['torn-note', att.title || 'blush']}>
                          <button type="button" class="rm-scrap" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                          <p>{att.ascii_payload}</p>
                        </aside>
                      {:else if att.kind === 'voice_memo'}
                        <div class="voice-scrap">
                          <span>♪ {att.title}</span>
                          <code>{att.ascii_payload}</code>
                          <small>{((att.duration_ms ?? 0) / 1000).toFixed(1)}s</small>
                          <button type="button" class="rm-scrap inline" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                        </div>
                      {:else if att.kind === 'ink_doodle' && att.blob_ref}
                        <figure class="sketch-scrap">
                          <button type="button" class="rm-scrap" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                          <img src={att.blob_ref} alt={att.title} />
                          <figcaption>{att.title}</figcaption>
                        </figure>
                      {/if}
                    {/each}
                  </div>
                {/if}
              </div>

              {#if currentEntry.sealed_flap !== null}
                <div class={['secret-flap-crease', flapOpen && 'unfolded']}>
                  <button
                    type="button"
                    class="flap-toggle"
                    onclick={() => {
                      playPaperTurnSound();
                      flapOpen = !flapOpen;
                    }}
                  >
                    {flapOpen ? '封 · Fold Secret Flap Shut' : '封 · Lift Folded Secret Washi Flap'}
                  </button>
                  {#if flapOpen}
                    <textarea
                      class="flap-textarea"
                      rows="2"
                      value={currentEntry.sealed_flap}
                      oninput={(e) => patchEntry({ sealed_flap: e.currentTarget.value })}
                    ></textarea>
                  {/if}
                </div>
              {/if}

              <div class="body-row">
                <span class="body-tag">身 Body</span>
                <input
                  type="text"
                  class="body-in"
                  value={currentEntry.body_feel}
                  placeholder="Where did today settle in your body?"
                  oninput={(e) => patchEntry({ body_feel: e.currentTarget.value })}
                />
              </div>

              {#if currentEntry.tags.length > 0}
                <div class="margin-tags">
                  {#each currentEntry.tags as tag (tag)}
                    <span>#{tag}</span>
                  {/each}
                </div>
              {/if}
            {/if}

            <footer class="folio-foot">
              <span>{currentIndex + 1} / {spreads.length}</span>
              <button
                type="button"
                class="turn-link"
                disabled={!canGoNext}
                onclick={() => triggerFlip('next')}
                aria-label="Flip to next spread"
              >
                Next Folio →
              </button>
            </footer>
          </div>

          {#if canGoNext}
            <div
              class="peel-edge right"
              role="presentation"
              onpointerdown={(e) => startEdgeDrag('next', e)}
              onpointermove={moveEdgeDrag}
              onpointerup={endEdgeDrag}
              onpointercancel={endEdgeDrag}
              title="Drag left to turn forward"
            ></div>
          {/if}
        </section>
      {:else if activeTab === 'stamps' && currentEntry}
        <!-- IN-BOOK STAMP & SHUNIKU INKSTONE SPREAD (NO OUTSIDE BOX!) -->
        <section class="burnt-leaf left-leaf" aria-label="Shuniku Inkstone & Hanko Seals">
          <div class="kyokaku-burnt">
            <span class="folio-sub">朱肉 · SHUNIKU INKSTONE &amp; CARVED HANKO</span>
            <h2 class="leaf-brush-title">Inkstone &amp; Seals</h2>

            <div class="inbook-shuniku-row">
              <div class={['shuniku-well', dippingShuniku && 'dipping']}>
                <div class="shuniku-paste"><span>朱肉</span></div>
              </div>
              <div class="shuniku-note">
                <strong>Cinnabar Stamp Paste</strong>
                <p>Tap any heavy Braille-ASCII woodblock stamp on the right leaf to etch it onto today's folio.</p>
              </div>
            </div>

            <div class="hanko-grid">
              {#each HANKO_PRESETS as preset (preset.glyph)}
                <button
                  type="button"
                  class={['hanko-block', currentEntry.hanko_stamp?.glyph === preset.glyph && 'active']}
                  onclick={() => stampHanko(preset.glyph, preset.caption)}
                >
                  <span>{preset.glyph}</span>
                  <small>{preset.caption}</small>
                </button>
              {/each}
            </div>

            <div class="inline-form">
              <input
                type="text"
                maxlength="2"
                bind:value={customHanko}
                placeholder="印"
                class="short-kanji"
                aria-label="Custom Hanko character"
              />
              <button
                type="button"
                class="burnt-btn"
                onclick={() => {
                  if (customHanko.trim()) {
                    stampHanko(customHanko.trim(), 'Personal');
                    customHanko = '';
                  }
                }}
              >
                Stamp Custom Seal
              </button>
            </div>

            <div class="vital-tally-box">
              <div class="vital-line">
                <span>Energy ({currentEntry.energy_level ?? 60})</span>
                <div class="tally-btns">
                  {#each [1, 2, 3, 4, 5] as n (n)}
                    <button
                      type="button"
                      class={['tally-chip', (currentEntry.energy_level ?? 60) >= n * 20 && 'lit']}
                      onclick={() => setVitalDrop('energy_level', n)}
                    >
                      {TALLY[n - 1]}
                    </button>
                  {/each}
                </div>
              </div>
              <div class="vital-line">
                <span>Calm ({currentEntry.calm_level ?? 60})</span>
                <div class="tally-btns">
                  {#each [1, 2, 3, 4, 5] as n (n)}
                    <button
                      type="button"
                      class={['tally-chip', (currentEntry.calm_level ?? 60) >= n * 20 && 'lit']}
                      onclick={() => setVitalDrop('calm_level', n)}
                    >
                      {TALLY[n - 1]}
                    </button>
                  {/each}
                </div>
              </div>
            </div>

            <div class="inline-form">
              <input
                type="text"
                bind:value={customEmotionLabel}
                placeholder="Etch custom nuance…"
                onkeydown={(e) => e.key === 'Enter' && addCustomNuance()}
              />
              <button type="button" class="burnt-btn" onclick={addCustomNuance}>+ Etch</button>
            </div>

            <div class="inline-form">
              <input
                type="text"
                bind:value={tagInput}
                placeholder="Add #tag…"
                onkeydown={(e) => e.key === 'Enter' && addTag()}
              />
              <button type="button" class="burnt-btn" onclick={addTag}>+ Tag</button>
            </div>

            {#if currentEntry.tags.length > 0}
              <div class="tag-list-row">
                {#each currentEntry.tags as tag (tag)}
                  <button type="button" class="tag-chip" onclick={() => removeTag(tag)}>#{tag} ×</button>
                {/each}
              </div>
            {/if}

            <footer class="folio-foot">
              <button type="button" class="burnt-btn primary" onclick={() => switchTab('spread')}>
                ← Return to Folio
              </button>
            </footer>
          </div>
        </section>

        {@render fukurotojiCrease()}

        <section class="burnt-leaf right-leaf" aria-label="Heavy Braille-ASCII Woodblock Stamp Rack">
          <div class="kyokaku-burnt">
            <span class="folio-sub">木版 · HEAVY HIGH-RENDER BRAILLE-ASCII STAMPS</span>
            <h2 class="leaf-brush-title">Woodblock Feeling Stamps</h2>

            <div class="stamp-catalog-grid">
              {#each stampCatalogBlocks as block (block.item.emotion)}
                <div class={['catalog-stamp-cell', block.activeEmo && 'stamped']}>
                  <button
                    type="button"
                    class="catalog-stamp-btn"
                    onclick={() => toggleEmotionStamp(block.item.emotion)}
                    aria-label={`${block.item.label} (${block.item.artworkName})`}
                  >
                    <div class="stamp-braille-frame catalog">
                      <pre class="stamp-braille-art">{block.item.asciiArt}</pre>
                      <span class="stamp-red-chop">{block.item.sealChar}</span>
                    </div>
                    <span class="cat-title">{block.item.label} · {block.item.kanji}</span>
                  </button>
                  {#if block.activeEmo}
                    <div class="tally-row">
                      {#each [1, 2, 3, 4, 5] as p (p)}
                        <button
                          type="button"
                          class={['tally-mark', intensityToPetals(block.activeEmo.intensity) >= p && 'lit']}
                          onclick={() => setEmotionPetals(block.activeIdx, p)}
                        >
                          {TALLY[p - 1]}
                        </button>
                      {/each}
                    </div>
                  {/if}
                </div>
              {/each}
            </div>
          </div>
        </section>
      {:else if activeTab === 'etch' && currentEntry}
        <!-- IN-BOOK PHOTO->ASCII ETCHING, TANZAKU, VOICE, BRUSH & RITUALS SPREAD -->
        <section class="burnt-leaf left-leaf" aria-label="Photo to ASCII, Notes, Voice & Brush">
          <div class="kyokaku-burnt">
            <span class="folio-sub">貼 · ETCH &amp; PASTE ONTO WASHI</span>
            <h2 class="leaf-brush-title">Woodblock Studio</h2>

            <div class="etch-tool-tabs">
              <button type="button" class={['burnt-btn', etchTool === 'photo' && 'primary']} onclick={() => (etchTool = 'photo')}>
                Photo → ASCII
              </button>
              <button type="button" class={['burnt-btn', etchTool === 'fusen' && 'primary']} onclick={() => (etchTool = 'fusen')}>
                Torn Slip
              </button>
              <button type="button" class={['burnt-btn', etchTool === 'voice' && 'primary']} onclick={() => (etchTool = 'voice')}>
                Voice Wave
              </button>
              <button type="button" class={['burnt-btn', etchTool === 'doodle' && 'primary']} onclick={() => (etchTool = 'doodle')}>
                Dry Brush
              </button>
            </div>

            <div class="side-pick-row">
              <span>Paste onto:</span>
              <button type="button" class={['burnt-btn', targetSide === 'left_day' && 'primary']} onclick={() => (targetSide = 'left_day')}>
                Left (Day)
              </button>
              <button type="button" class={['burnt-btn', targetSide === 'right_truth' && 'primary']} onclick={() => (targetSide = 'right_truth')}>
                Right (Truth)
              </button>
            </div>

            {#if etchTool === 'photo'}
              <div class="studio-col">
                <input type="file" accept="image/png,image/jpeg,image/webp" onchange={handlePhotoFileChange} />
                <input type="text" bind:value={photoCaption} placeholder="Polaroid caption…" />
                <select
                  bind:value={photoStyle}
                  onchange={() => {
                    if (lastPhotoBytes) void runPhotoConversion(lastPhotoBytes);
                  }}
                >
                  <option value="braille_ultra">Braille Ultra (8× Sub-Pixel)</option>
                  <option value="woodblock_atkinson">Woodblock Atkinson Print</option>
                  <option value="sumi_ink_dense">Heavy Sumi Ink Ramp</option>
                  <option value="floyd_steinberg_ink">Floyd-Steinberg Soot Wash</option>
                </select>
                <div class="vital-line">
                  <span>Ink Depth</span>
                  <div class="tally-btns">
                    {#each [1, 2, 3, 4, 5] as n (n)}
                      <button
                        type="button"
                        class={['tally-chip', photoContrast >= n && 'lit']}
                        onclick={() => {
                          photoContrast = n;
                          if (lastPhotoBytes) void runPhotoConversion(lastPhotoBytes);
                        }}
                      >
                        {TALLY[n - 1]}
                      </button>
                    {/each}
                  </div>
                </div>
                <pre class="photo-ascii-out">{photoPreviewText || 'Pick any PNG / JPEG / WebP photo\nto etch it into heavy Sumi-ink ASCII.'}</pre>
                <button
                  type="button"
                  class="burnt-btn primary"
                  disabled={!photoPreviewText || photoConverting}
                  onclick={() => void pastePhotoPolaroid()}
                >
                  {photoConverting ? 'Etching Ink…' : 'Paste ASCII Print onto Page'}
                </button>
              </div>
            {:else if etchTool === 'fusen'}
              <div class="studio-col">
                <div class="swatch-row">
                  {#each ['ochre', 'blush', 'sage', 'indigo'] as color (color)}
                    <button
                      type="button"
                      class={['scrap-swatch', color, fusenColor === color && 'selected']}
                      onclick={() => (fusenColor = color as typeof fusenColor)}
                    >
                      {color}
                    </button>
                  {/each}
                </div>
                <textarea
                  rows="5"
                  bind:value={fusenText}
                  placeholder="Write a margin thought, quote, or reminder..."
                ></textarea>
                <button type="button" class="burnt-btn primary" onclick={() => void pinFusenSlip()}>
                  Pin Torn Slip to Page
                </button>
              </div>
            {:else if etchTool === 'voice'}
              <div class="studio-col">
                <input type="text" bind:value={voiceTitle} placeholder="Title this spoken note…" />
                <div class="voice-ascii-preview">{barsToAscii(voiceBars)} · {(voiceMs / 1000).toFixed(1)}s</div>
                {#if !recordingVoice}
                  <button type="button" class="burnt-btn primary" onclick={() => void startVoiceRecording()}>
                    ● Begin Voice Capture
                  </button>
                {:else}
                  <button type="button" class="burnt-btn primary" onclick={() => void stopAndSaveVoice()}>
                    ■ Stop &amp; Stamp Waveform
                  </button>
                {/if}
              </div>
            {:else}
              <div class="studio-col">
                <div class="inline-form">
                  <input type="text" bind:value={doodleTitle} placeholder="Sketch title…" />
                  <button type="button" class={['burnt-btn', doodleInk === '#1a130e' && 'primary']} onclick={() => (doodleInk = '#1a130e')}>Soot</button>
                  <button type="button" class={['burnt-btn', doodleInk === '#9b291e' && 'primary']} onclick={() => (doodleInk = '#9b291e')}>Cinnabar</button>
                  <button type="button" class="burnt-btn" onclick={clearDoodle}>Clear</button>
                </div>
                <canvas
                  bind:this={doodleCanvas}
                  width="420"
                  height="170"
                  class="inbook-brush-pad"
                  onpointerdown={doodleDown}
                  onpointermove={doodleMove}
                  onpointerup={doodleUp}
                  onpointerleave={doodleUp}
                ></canvas>
                <button type="button" class="burnt-btn primary" onclick={() => void saveDoodleToPage()}>
                  Paste Dry-Brush Sketch onto Page
                </button>
              </div>
            {/if}
          </div>
        </section>

        {@render fukurotojiCrease()}

        <section class="burnt-leaf right-leaf" aria-label="Secret Flap, Time Capsule & Burn Ritual">
          <div class="kyokaku-burnt">
            <span class="folio-sub">火 · SEALS, FOLDS &amp; IMPERMANENCE</span>
            <h2 class="leaf-brush-title">Book Rituals</h2>

            <div class="ritual-stack">
              <div class="ritual-scrap">
                <strong>封 Folded Secret Flap</strong>
                <p>Fold a hidden mulberry paper crease on the right page — excluded from FTS5 search.</p>
                <button type="button" class="burnt-btn" onclick={toggleSecretFlap}>
                  {currentEntry.sealed_flap !== null ? 'Remove Folded Flap' : 'Fold Secret Flap'}
                </button>
              </div>

              <div class="ritual-scrap">
                <strong>時 Time Capsule Seal</strong>
                <p>Seal this spread shut until a future day arrives.</p>
                <div class="inline-form">
                  <button type="button" class={['burnt-btn', capsuleDays === 7 && 'primary']} onclick={() => (capsuleDays = 7)}>7d</button>
                  <button type="button" class={['burnt-btn', capsuleDays === 30 && 'primary']} onclick={() => (capsuleDays = 30)}>30d</button>
                  <button type="button" class={['burnt-btn', capsuleDays === 365 && 'primary']} onclick={() => (capsuleDays = 365)}>1y</button>
                  <button type="button" class="burnt-btn primary" onclick={sealTimeCapsule}>Seal Leaf</button>
                </div>
              </div>

              <div class="ritual-scrap">
                <strong>葉 Stitch Continuation Leaf</strong>
                <p>Bind an extra overflow sheet onto this spread ({currentEntry.extra_pages.length} stitched).</p>
                <button type="button" class="burnt-btn" onclick={appendContinuationLeaf}>
                  ＋ Stitch Overflow Leaf
                </button>
              </div>

              <div class="ritual-scrap burn">
                <strong>火 Impermanence Burn Ritual</strong>
                <p>Reduce this folio to ash with optional cryptographic wipe of text &amp; attachments.</p>
                <label class="wipe-row">
                  <input type="checkbox" bind:checked={burnHardWipe} />
                  <span>Hard wipe text from SQLite</span>
                </label>
                <button
                  type="button"
                  class="burnt-btn primary"
                  onclick={() => void onBurnEntry(currentEntry.id, burnHardWipe)}
                >
                  Burn This Spread
                </button>
              </div>
            </div>
          </div>
        </section>
      {:else if activeTab === 'index'}
        <section class="burnt-leaf left-leaf" aria-label="Table of Contents">
          <div class="kyokaku-burnt">
            <span class="folio-sub">目次 · TABLE OF CONTENTS</span>
            <h2 class="leaf-brush-title">Chronicle of Leaves</h2>
            <div class="index-list">
              {#each spreads as item, idx (item.entry.id)}
                <button
                  type="button"
                  class={['index-row', idx === currentIndex && 'active']}
                  onclick={() => {
                    onSelectIndex(idx);
                    activeTab = 'spread';
                  }}
                >
                  <span class="row-date">{item.entry.entry_date}</span>
                  <span class="row-title">{item.entry.title || 'Untitled Leaf'}</span>
                  {#if item.entry.is_bookmarked}
                    <span class="row-pin">栞</span>
                  {/if}
                </button>
              {/each}
            </div>
            <button type="button" class="burnt-btn primary" onclick={onNewSpread}>
              ＋ Stitch New Daily Folio
            </button>
          </div>
        </section>

        {@render fukurotojiCrease()}

        <section class="burnt-leaf right-leaf" aria-label="Bookmarked Leaves">
          <div class="kyokaku-burnt">
            <span class="folio-sub">栞 · CRIMSON SILK RIBBONS</span>
            <h2 class="leaf-brush-title">Pinned Leaves</h2>
            <div class="index-list">
              {#each spreads.filter((s) => s.entry.is_bookmarked) as pinned (pinned.entry.id)}
                <button type="button" class="index-row" onclick={() => jumpToEntry(pinned.entry.id)}>
                  <span class="row-date">{pinned.entry.entry_date}</span>
                  <span class="row-title">{pinned.entry.title || 'Untitled Leaf'}</span>
                  <span class="row-pin">栞</span>
                </button>
              {/each}
            </div>
          </div>
        </section>
      {:else if activeTab === 'search'}
        <section class="burnt-leaf left-leaf" aria-label="Search Volume">
          <div class="kyokaku-burnt">
            <span class="folio-sub">探 · LOCAL SQLITE FTS5</span>
            <h2 class="leaf-brush-title">Search Ink &amp; Ash</h2>
            <form
              class="inline-form"
              onsubmit={(e) => {
                e.preventDefault();
                void runSearch();
              }}
            >
              <input
                type="search"
                bind:value={searchQuery}
                placeholder="Search words, feelings, or tags…"
                aria-label="Search journal entries"
              />
              <button type="submit" class="burnt-btn primary">
                {searching ? 'Searching…' : 'Search'}
              </button>
            </form>
          </div>
        </section>

        {@render fukurotojiCrease()}

        <section class="burnt-leaf right-leaf" aria-label="Search Results">
          <div class="kyokaku-burnt">
            <span class="folio-sub">MATCHES</span>
            <h2 class="leaf-brush-title">
              {searchHits.length} {searchHits.length === 1 ? 'Match' : 'Matches'}
            </h2>
            <div class="index-list">
              {#each searchHits as hit (hit.entry_id)}
                <button type="button" class="index-row hit" onclick={() => jumpToEntry(hit.entry_id)}>
                  <div>
                    <span class="row-date">{hit.entry_date}</span>
                    <strong>{hit.title || 'Untitled Leaf'}</strong>
                    <p>{hit.snippet}</p>
                  </div>
                </button>
              {/each}
            </div>
          </div>
        </section>
      {:else if activeTab === 'theme'}
        <section class="burnt-leaf left-leaf" aria-label="Scorched Paper Palettes">
          <div class="kyokaku-burnt">
            <span class="folio-sub">墨 · AGED &amp; SINGED PAPER</span>
            <h2 class="leaf-brush-title">Washi &amp; Soot Palette</h2>
            <div class="palette-stack">
              {#each themeList as item (item.id)}
                <button
                  type="button"
                  class={['palette-opt', book.theme === item.id && 'selected']}
                  onclick={() => onChangeTheme(item.id)}
                >
                  <span
                    class="palette-swatch"
                    style="background: {item.paperBase}; color: {item.inkPrimary}; border-color: {item.vermilion};"
                  >
                    {item.kanji}
                  </span>
                  <span class="palette-meta">
                    <strong>{item.name}</strong>
                    <small>{item.tagline}</small>
                  </span>
                </button>
              {/each}
            </div>
          </div>
        </section>

        {@render fukurotojiCrease()}

        <section class="burnt-leaf right-leaf" aria-label="Heavy ASCII Masterwork Gallery">
          <div class="kyokaku-burnt">
            <div class="folio-head">
              <div>
                <span class="folio-sub">山水 · HEAVY HIGH-RENDER ASCII</span>
                <h2 class="leaf-brush-title">Living Ink Gallery</h2>
              </div>
              <div class="inline-ascii-chops" role="group" aria-label="Gallery ASCII Mode">
                <button type="button" class={['ascii-chop', asciiMode === 'braille' && 'active']} onclick={() => onChangeAsciiMode('braille')}>
                  Braille 8×
                </button>
                <button type="button" class={['ascii-chop', asciiMode === 'directional' && 'active']} onclick={() => onChangeAsciiMode('directional')}>
                  ASCII
                </button>
                <button type="button" class={['ascii-chop', asciiMode === 'kanji' && 'active']} onclick={() => onChangeAsciiMode('kanji')}>
                  漢字 Wash
                </button>
              </div>
            </div>

            <div class="sumi-art-box gallery">
              <SumiAsciiCanvas
                scene={previewScene}
                theme={book.theme}
                mode={asciiMode}
                intensity={0.88}
                densityScale={1.1}
                ariaLabel="Masterwork gallery ASCII preview"
              />
            </div>

            <div class="scene-grid">
              {#each sceneList as sc (sc.id)}
                <button
                  type="button"
                  class={['scene-btn', previewScene === sc.id && 'selected']}
                  onclick={() => (previewScene = sc.id)}
                >
                  <span class="sc-kanji">{sc.kanji}</span>
                  <span>{sc.name}</span>
                </button>
              {/each}
            </div>
          </div>
        </section>
      {/if}

      <PageCurlCanvas progress={curlProgress} direction={curlDirection} {palette} />
    </div>

    <div class="fanned-burnt-pages right" aria-hidden="true"></div>

    <!-- Torn Burnt-Paper Index Slips Tucked Directly Between the Pages (ZERO outside toolbar!) -->
    <nav class="torn-edge-slips" aria-label="Book Page Slips">
      <button type="button" class={['edge-slip', activeTab === 'spread' && 'active']} onclick={() => switchTab('spread')}>
        <span>頁</span>
        <small>Folio</small>
      </button>
      <button type="button" class={['edge-slip', activeTab === 'stamps' && 'active']} onclick={() => switchTab('stamps')}>
        <span>朱</span>
        <small>Stamps</small>
      </button>
      <button type="button" class={['edge-slip', activeTab === 'etch' && 'active']} onclick={() => switchTab('etch')}>
        <span>貼</span>
        <small>Etch</small>
      </button>
      <button type="button" class={['edge-slip', activeTab === 'index' && 'active']} onclick={() => switchTab('index')}>
        <span>目</span>
        <small>Index</small>
      </button>
      <button type="button" class={['edge-slip', activeTab === 'search' && 'active']} onclick={() => switchTab('search')}>
        <span>探</span>
        <small>Search</small>
      </button>
      <button type="button" class={['edge-slip', activeTab === 'theme' && 'active']} onclick={() => switchTab('theme')}>
        <span>墨</span>
        <small>Ink</small>
      </button>
      <button type="button" class="edge-slip books" onclick={onOpenShelf}>
        <span>架</span>
        <small>Books</small>
      </button>
    </nav>
  </div>
</div>

<style>
  .burnt-book-stage {
    width: 100%;
    height: 100%;
    padding: 18px 20px 18px 18px;
    display: grid;
    place-items: center;
  }

  .burnt-open-book {
    position: relative;
    width: min(1110px, 98%);
    height: min(726px, 96%);
    display: flex;
    align-items: stretch;
  }

  .shiori-ribbon {
    position: absolute;
    top: -5px;
    left: calc(50% - 26px);
    transform: translateX(-50%);
    width: 24px;
    height: 36px;
    background: linear-gradient(180deg, #98291e, #6b1912);
    border: none;
    color: #efe2c6;
    font-family: var(--font-brush);
    font-size: 0.78rem;
    clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%);
    cursor: pointer;
    z-index: 30;
    transition: height 0.18s var(--ease);
  }

  .shiori-ribbon.pinned {
    height: 50px;
  }

  /* Coarse Singed Multi-Leaf Outer Edges */
  .fanned-burnt-pages {
    width: 12px;
    margin: 5px 0;
    flex-shrink: 0;
    background: repeating-linear-gradient(
      90deg,
      #8b704c 0px,
      var(--paper-base) 1.5px,
      #644c30 2.5px,
      var(--page-stack) 4px
    );
    box-shadow: 0 12px 26px rgba(14, 8, 4, 0.34);
  }

  .fanned-burnt-pages.left {
    border-left: 3.5px solid var(--cover-base);
  }

  .fanned-burnt-pages.right {
    border-right: 3.5px solid var(--cover-base);
  }

  .burnt-spread-body {
    position: relative;
    flex: 1;
    min-width: 0;
    min-height: 0;
    display: grid;
    grid-template-columns: 1fr 24px 1fr;
    background-color: var(--paper-base);
    background-image:
      radial-gradient(ellipse at 50% 50%, transparent 56%, rgba(46, 28, 12, 0.28) 100%),
      linear-gradient(0deg, var(--paper-tint), var(--paper-tint)),
      url('/assets/materials/burnt_washi_page.jpg');
    background-size: 100% 100%, 100% 100%, cover;
    border-top: 2.5px solid #2b1d12;
    border-bottom: 3.5px solid #2b1d12;
    box-shadow:
      0 22px 48px rgba(14, 8, 4, 0.44),
      inset 0 0 34px rgba(42, 24, 10, 0.32);
    overflow: hidden;
  }

  /* Tiny Discreet Ink Controls Stamped Directly into the Upper Paper Margin */
  .margin-fold-mark {
    position: absolute;
    top: 2px;
    left: 16px;
    z-index: 20;
    background: rgba(235, 220, 190, 0.78);
    border: 1px solid rgba(52, 36, 20, 0.36);
    padding: 1px 7px;
    color: var(--ink-primary);
    font-family: var(--font-brush);
    font-size: 0.68rem;
    cursor: pointer;
  }

  .margin-fold-mark:hover {
    color: var(--vermilion);
    border-color: var(--vermilion);
  }

  .margin-win-marks {
    position: absolute;
    top: 2px;
    right: 16px;
    z-index: 20;
    display: flex;
    align-items: center;
    gap: 5px;
  }

  .ink-save-state {
    font-family: var(--font-mono);
    font-size: 0.56rem;
    color: var(--ink-muted);
    opacity: 0.72;
    margin-right: 4px;
  }

  .margin-dot {
    width: 18px;
    height: 18px;
    border: 1px solid rgba(52, 36, 20, 0.32);
    background: rgba(235, 220, 190, 0.55);
    color: var(--ink-primary);
    font-size: 0.68rem;
    line-height: 1;
    display: grid;
    place-items: center;
    cursor: pointer;
  }

  .margin-dot.drag { cursor: grab; }
  .margin-dot.close:hover { background: var(--vermilion); color: #fff6e8; }

  .burnt-leaf {
    position: relative;
    padding: 23px 18px 13px;
    color: var(--ink-primary);
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  .left-leaf {
    background: linear-gradient(90deg, rgba(46, 28, 12, 0.14) 0%, transparent 12%, transparent 84%, rgba(30, 18, 8, 0.22) 100%);
  }

  .right-leaf {
    background: linear-gradient(90deg, rgba(30, 18, 8, 0.22) 0%, transparent 16%, transparent 88%, rgba(46, 28, 12, 0.14) 100%);
  }

  .burnt-leaf.drop-target {
    box-shadow: inset 0 0 0 2px var(--vermilion);
  }

  /* Rough Hand-Carved Double-Line Kyōkaku Woodblock Border */
  .kyokaku-burnt {
    flex: 1;
    min-height: 0;
    border: 1.8px solid rgba(28, 19, 12, 0.74);
    outline: 1px solid rgba(28, 19, 12, 0.32);
    outline-offset: -4px;
    padding: 12px 15px 9px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    overflow: hidden;
  }

  /* Center Fold Crease (Draggable Spine) */
  .burnt-fold-crease {
    background: linear-gradient(
      90deg,
      rgba(38, 24, 12, 0.24) 0%,
      rgba(18, 10, 4, 0.48) 48%,
      rgba(18, 10, 4, 0.48) 52%,
      rgba(38, 24, 12, 0.22) 100%
    );
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    padding: 28px 0;
    cursor: grab;
  }

  .hanshin-tail {
    width: 10px;
    height: 14px;
    background: rgba(24, 16, 10, 0.56);
    clip-path: polygon(0 0, 100% 0, 100% 70%, 50% 100%, 0 70%);
  }

  .hanshin-tail.bottom {
    transform: rotate(180deg);
  }

  .hanshin-title {
    writing-mode: vertical-rl;
    font-family: var(--font-brush);
    font-size: 0.64rem;
    letter-spacing: 0.2em;
    color: rgba(26, 17, 10, 0.55);
  }

  .hanshin-num {
    font-family: var(--font-mono);
    font-size: 0.54rem;
    color: rgba(26, 17, 10, 0.58);
  }

  .folio-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }

  .date-cluster {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .kanji-box {
    width: 28px;
    height: 28px;
    border: 1.6px solid var(--ink-primary);
    display: grid;
    place-items: center;
    font-family: var(--font-brush);
    font-size: 1rem;
  }

  .kanji-box.truth {
    border-color: var(--vermilion);
    color: var(--vermilion);
  }

  .folio-date,
  .truth-heading {
    display: block;
    font-family: var(--font-brush);
    font-size: 1.04rem;
    font-weight: 400;
  }

  .folio-sub {
    display: block;
    font-family: var(--font-mono);
    font-size: 0.55rem;
    letter-spacing: 0.14em;
    color: var(--ink-muted);
  }

  .head-right-cluster {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .inline-ascii-chops {
    display: inline-flex;
    border: 1px solid rgba(40, 27, 16, 0.45);
    background: rgba(235, 219, 186, 0.5);
  }

  .ascii-chop {
    border: none;
    background: transparent;
    color: var(--ink-muted);
    font-family: var(--font-mono);
    font-size: 0.58rem;
    padding: 3px 6px;
    cursor: pointer;
  }

  .ascii-chop.active {
    background: #231810;
    color: #efe2c4;
  }

  .hanko-tap {
    appearance: none;
    background: none;
    border: none;
    padding: 0;
    cursor: pointer;
  }

  .ink-stamp-trigger {
    background: rgba(155, 41, 30, 0.12);
    border: 1.4px solid var(--vermilion);
    color: var(--vermilion);
    font-family: var(--font-brush);
    font-size: 0.78rem;
    padding: 3px 10px;
    cursor: pointer;
  }

  .ink-stamp-trigger:hover {
    background: var(--vermilion);
    color: #f6ead2;
  }

  .sumi-art-box {
    position: relative;
    height: 162px;
    flex-shrink: 0;
    border: 1.4px solid rgba(30, 20, 12, 0.5);
    overflow: hidden;
  }

  .sumi-art-box.gallery {
    height: 244px;
  }

  .plate-caption {
    position: absolute;
    right: 4px;
    bottom: 4px;
    font-family: var(--font-brush);
    font-size: 0.66rem;
    color: var(--ink-primary);
    background: rgba(226, 209, 174, 0.92);
    padding: 1px 6px;
    border: 1px solid rgba(44, 30, 18, 0.4);
  }

  /* Heavy High-Render Braille-ASCII Woodblock Stamps on the Burnt Washi Page! */
  .ascii-stamps-band {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    flex-wrap: wrap;
    min-height: 98px;
    padding: 4px 2px 8px;
    border-bottom: 1px dashed rgba(42, 28, 16, 0.34);
  }

  .empty-etch-hint {
    width: 100%;
    padding: 18px 12px;
    background: transparent;
    border: 1px dashed rgba(155, 41, 30, 0.45);
    color: var(--ink-muted);
    font-family: var(--font-serif);
    font-size: 0.78rem;
    cursor: pointer;
  }

  .etched-ascii-stamp {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    transform: rotate(var(--tilt, 0deg));
    animation: stampPress 0.24s var(--ease);
  }

  .stamp-braille-frame {
    position: relative;
    padding: 4px 5px;
    background: rgba(214, 194, 156, 0.38);
    border: 1.4px solid rgba(30, 20, 12, 0.62);
    outline: 1px solid rgba(30, 20, 12, 0.24);
    outline-offset: -3px;
  }

  .stamp-braille-frame.catalog {
    padding: 5px 6px;
  }

  .stamp-braille-art {
    margin: 0;
    font-family: var(--font-mono);
    font-size: 0.36rem;
    line-height: 0.94;
    color: var(--ink-primary);
    letter-spacing: -0.02em;
    white-space: pre;
  }

  .stamp-red-chop {
    position: absolute;
    right: 3px;
    bottom: 3px;
    width: 15px;
    height: 15px;
    background: var(--vermilion);
    color: #f6ead2;
    font-family: var(--font-brush);
    font-size: 0.62rem;
    display: grid;
    place-items: center;
    border: 1px solid rgba(255, 240, 215, 0.4);
  }

  .stamp-word {
    font-family: var(--font-brush);
    font-size: 0.72rem;
    color: var(--ink-primary);
  }

  .tally-row {
    display: flex;
    gap: 2px;
  }

  .tally-mark {
    border: none;
    background: transparent;
    color: rgba(155, 41, 30, 0.3);
    font-family: var(--font-brush);
    font-size: 0.66rem;
    padding: 0 2px;
    cursor: pointer;
  }

  .tally-mark.lit {
    color: var(--vermilion);
    font-weight: 700;
  }

  .rm-stamp {
    position: absolute;
    top: -6px;
    right: -6px;
    width: 16px;
    height: 16px;
    border: 1px solid rgba(44, 30, 18, 0.5);
    background: #e5d4b0;
    color: var(--ink-primary);
    font-size: 0.68rem;
    line-height: 1;
    cursor: pointer;
    opacity: 0;
    z-index: 3;
  }

  .etched-ascii-stamp:hover .rm-stamp {
    opacity: 1;
  }

  .brush-title-in {
    flex: 0 0 auto;
    width: 100%;
    border: none;
    border-bottom: 1px dashed rgba(44, 30, 18, 0.28);
    padding: 2px 0 4px;
    background: transparent;
    color: var(--ink-primary);
    font-family: var(--font-brush);
    font-size: 1.38rem;
    line-height: 1.25;
    outline: none;
    user-select: text;
  }

  .washi-scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-right: 4px;
  }

  .burnt-lines {
    width: 100%;
    min-height: 140px;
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

  .burnt-lines.truth-lines { min-height: 165px; }
  .burnt-lines.compact { min-height: 78px; }

  .placed-scraps {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .etched-polaroid,
  .sketch-scrap {
    position: relative;
    margin: 0;
    padding: 8px 8px 6px;
    background: rgba(236, 222, 192, 0.72);
    border: 1.4px solid rgba(36, 24, 14, 0.55);
  }

  .etched-polaroid pre {
    margin: 0;
    font-family: var(--font-mono);
    font-size: 0.44rem;
    line-height: 1.02;
    overflow: hidden;
  }

  .sketch-scrap img {
    display: block;
    width: 100%;
    max-height: 112px;
    object-fit: contain;
  }

  .etched-polaroid figcaption,
  .sketch-scrap figcaption {
    margin-top: 4px;
    font-family: var(--font-brush);
    font-size: 0.74rem;
    color: var(--ink-muted);
    text-align: center;
  }

  .torn-note {
    position: relative;
    padding: 7px 24px 7px 11px;
    border-left: 3px solid var(--vermilion);
    border-top: 1px dashed rgba(48, 32, 18, 0.34);
    border-bottom: 1px dashed rgba(48, 32, 18, 0.34);
    font-family: var(--font-serif);
    font-size: 0.78rem;
  }

  .torn-note.ochre { background: rgba(226, 200, 148, 0.62); }
  .torn-note.blush { background: rgba(224, 184, 174, 0.62); }
  .torn-note.sage { background: rgba(196, 208, 182, 0.62); }
  .torn-note.indigo { background: rgba(188, 200, 212, 0.62); }
  .torn-note p { margin: 0; }

  .voice-scrap {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 5px 9px;
    background: rgba(228, 212, 178, 0.56);
    border: 1px solid rgba(46, 32, 18, 0.35);
    font-size: 0.72rem;
  }

  .voice-scrap code {
    flex: 1;
    color: var(--vermilion);
    font-family: var(--font-mono);
  }

  .rm-scrap {
    position: absolute;
    top: 3px;
    right: 4px;
    background: none;
    border: none;
    color: var(--ink-muted);
    cursor: pointer;
  }

  .rm-scrap.inline { position: static; }

  .overflow-scrap {
    padding-top: 6px;
    border-top: 1px dashed var(--paper-rule);
  }

  .overflow-kicker {
    font-family: var(--font-mono);
    font-size: 0.58rem;
    color: var(--vermilion);
  }

  .secret-flap-crease {
    border: 1.4px dashed rgba(155, 41, 30, 0.56);
    background: rgba(155, 41, 30, 0.06);
    padding: 6px 9px;
  }

  .flap-toggle {
    background: none;
    border: none;
    padding: 0;
    color: var(--vermilion);
    font-family: var(--font-brush);
    font-size: 0.78rem;
    cursor: pointer;
  }

  .flap-textarea {
    width: 100%;
    margin-top: 4px;
    border: none;
    background: transparent;
    color: var(--ink-primary);
    font-family: var(--font-serif);
    font-style: italic;
    font-size: 0.8rem;
    resize: none;
    outline: none;
    user-select: text;
  }

  .body-row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-top: 5px;
    border-top: 1px solid var(--paper-rule);
  }

  .body-tag {
    font-family: var(--font-brush);
    font-size: 0.76rem;
    color: var(--ink-muted);
    white-space: nowrap;
  }

  .body-in {
    flex: 1;
    border: none;
    background: transparent;
    color: var(--ink-primary);
    font-family: var(--font-serif);
    font-size: 0.8rem;
    outline: none;
    user-select: text;
  }

  .margin-tags {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    font-family: var(--font-mono);
    font-size: 0.62rem;
    color: var(--ink-muted);
  }

  .folio-foot {
    margin-top: auto;
    padding-top: 4px;
    border-top: 1px solid var(--paper-rule);
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 0.74rem;
    color: var(--ink-muted);
  }

  .turn-link {
    background: none;
    border: none;
    color: var(--ink-primary);
    font-family: var(--font-brush);
    font-size: 0.82rem;
    cursor: pointer;
  }

  .turn-link:disabled {
    opacity: 0.34;
    cursor: default;
  }

  .kanji-leaf { font-family: var(--font-brush); }

  .peel-edge {
    position: absolute;
    top: 22px;
    bottom: 36px;
    width: 24px;
    z-index: 10;
    cursor: grab;
  }

  .peel-edge.left { left: 0; }
  .peel-edge.right { right: 0; }

  .ritual-ash-box {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    text-align: center;
    color: var(--ink-muted);
  }

  .ash-kanji { font-family: var(--font-brush); font-size: 2.2rem; color: var(--vermilion); }

  /* Torn Burnt-Paper Edge Slips Tucked Between Pages (ZERO external toolbar!) */
  .torn-edge-slips {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 16px 0 0;
    margin-left: -1px;
    z-index: 6;
  }

  .edge-slip {
    width: 46px;
    padding: 6px 4px;
    background-color: #dfcfa9;
    background-image: url('/assets/materials/burnt_washi_page.jpg');
    background-size: cover;
    border: 1.4px solid #352315;
    border-left: none;
    color: #1f160f;
    font-family: var(--font-brush);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1px;
    cursor: pointer;
    box-shadow: 4px 5px 12px rgba(14, 8, 4, 0.34);
    transition: transform 0.14s var(--ease);
  }

  .edge-slip span { font-size: 0.96rem; }
  .edge-slip small { font-family: var(--font-serif); font-size: 0.56rem; opacity: 0.85; }

  .edge-slip:hover,
  .edge-slip.active {
    transform: translate3d(5px, 0, 0);
    border-color: var(--vermilion);
  }

  .edge-slip.active span { color: var(--vermilion); }

  .edge-slip.books {
    margin-top: 6px;
    background: #8f261b;
    color: #f3e4c6;
    border-color: #4c150e;
  }

  /* In-Book Tool Leaves (Stamps / Etch / Index / Search / Ink Gallery) */
  .leaf-brush-title {
    margin: 0;
    font-family: var(--font-brush);
    font-size: 1.32rem;
    font-weight: 400;
  }

  .inbook-shuniku-row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 6px 0;
  }

  .shuniku-well {
    width: 62px;
    height: 62px;
    border-radius: 50%;
    padding: 5px;
    background: radial-gradient(circle at 35% 30%, #dfd2b6, #a89472 78%, #5e4b34);
    border: 1.6px solid #2b1d12;
    flex-shrink: 0;
    transition: transform 0.14s var(--ease);
  }

  .shuniku-well.dipping { transform: scale(0.9); }

  .shuniku-paste {
    width: 100%;
    height: 100%;
    border-radius: 50%;
    background: radial-gradient(circle at 38% 34%, #c43d30, #8f2319 68%, #5a120c);
    display: grid;
    place-items: center;
    color: #f4e4c8;
    font-family: var(--font-brush);
    font-size: 0.82rem;
  }

  .shuniku-note strong { font-family: var(--font-brush); font-size: 0.92rem; }
  .shuniku-note p { margin: 2px 0 0; font-size: 0.72rem; color: var(--ink-muted); line-height: 1.35; }

  .hanko-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 6px;
  }

  .hanko-block {
    background: rgba(235, 220, 188, 0.55);
    border: 1.4px solid rgba(155, 41, 30, 0.56);
    color: var(--vermilion);
    padding: 5px 4px;
    display: flex;
    flex-direction: column;
    align-items: center;
    cursor: pointer;
  }

  .hanko-block span { font-family: var(--font-brush); font-size: 1.06rem; }
  .hanko-block small { font-size: 0.58rem; color: var(--ink-muted); }
  .hanko-block.active { background: var(--vermilion); color: #f6ead2; }
  .hanko-block.active small { color: #f6ead2; }

  .stamp-catalog-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    overflow-y: auto;
    padding-right: 4px;
  }

  .catalog-stamp-cell {
    border: 1.2px solid rgba(40, 27, 16, 0.34);
    background: rgba(235, 220, 188, 0.42);
    padding: 6px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
  }

  .catalog-stamp-cell.stamped {
    border-color: var(--vermilion);
    background: rgba(155, 41, 30, 0.08);
  }

  .catalog-stamp-btn {
    appearance: none;
    background: none;
    border: none;
    padding: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    cursor: pointer;
    color: var(--ink-primary);
  }

  .cat-title {
    font-family: var(--font-brush);
    font-size: 0.76rem;
  }

  .vital-tally-box {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 6px 0;
    border-top: 1px dashed var(--paper-rule);
    border-bottom: 1px dashed var(--paper-rule);
  }

  .vital-line {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 0.74rem;
  }

  .tally-btns { display: flex; gap: 4px; }

  .tally-chip {
    width: 24px;
    height: 22px;
    border: 1px solid rgba(44, 30, 18, 0.42);
    background: transparent;
    color: var(--ink-muted);
    font-family: var(--font-brush);
    font-size: 0.76rem;
    cursor: pointer;
  }

  .tally-chip.lit {
    background: #241810;
    color: #efe2c4;
    border-color: #241810;
  }

  .inline-form {
    display: flex;
    gap: 6px;
    align-items: center;
  }

  .inline-form input[type='text'],
  .inline-form input[type='search'] {
    flex: 1;
    min-width: 0;
    background: rgba(244, 232, 204, 0.65);
    border: 1.2px solid rgba(44, 30, 18, 0.46);
    color: var(--ink-primary);
    padding: 5px 8px;
    font-family: var(--font-serif);
    font-size: 0.78rem;
    user-select: text;
  }

  .studio-col input[type='text'],
  .studio-col select,
  .studio-col textarea {
    flex: 0 0 auto;
    width: 100%;
    background: rgba(244, 232, 204, 0.65);
    border: 1.2px solid rgba(44, 30, 18, 0.46);
    color: var(--ink-primary);
    padding: 5px 8px;
    font-family: var(--font-serif);
    font-size: 0.78rem;
    user-select: text;
  }

  .studio-col textarea {
    flex: 1;
    min-height: 120px;
    resize: none;
  }

  .burnt-spread-body input[type='file'] {
    font-family: var(--font-serif);
    font-size: 0.72rem;
  }

  .burnt-spread-body input[type='file']::file-selector-button {
    background: #241810;
    color: #efe2c4;
    border: none;
    padding: 4px 10px;
    margin-right: 8px;
    font-family: var(--font-brush);
    cursor: pointer;
  }

  .short-kanji { max-width: 48px; text-align: center; }

  .burnt-btn {
    background: rgba(235, 220, 188, 0.62);
    border: 1.2px solid rgba(44, 30, 18, 0.54);
    color: var(--ink-primary);
    padding: 5px 10px;
    font-family: var(--font-brush);
    font-size: 0.76rem;
    cursor: pointer;
    white-space: nowrap;
  }

  .burnt-btn.primary {
    background: #241810;
    color: #efe2c4;
    border-color: #241810;
  }

  .burnt-btn:disabled { opacity: 0.42; cursor: default; }

  .tag-list-row { display: flex; gap: 5px; flex-wrap: wrap; }

  .tag-chip {
    background: rgba(40, 27, 16, 0.1);
    border: 1px solid rgba(40, 27, 16, 0.34);
    color: var(--ink-primary);
    font-family: var(--font-mono);
    font-size: 0.64rem;
    padding: 2px 7px;
    cursor: pointer;
  }

  .etch-tool-tabs,
  .side-pick-row {
    display: flex;
    gap: 5px;
    align-items: center;
    flex-wrap: wrap;
    font-size: 0.72rem;
  }

  .studio-col {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-height: 0;
  }

  .photo-ascii-out {
    margin: 0;
    flex: 1;
    min-height: 150px;
    overflow: auto;
    padding: 8px;
    background: rgba(236, 222, 190, 0.72);
    border: 1.4px solid #241810;
    font-family: var(--font-mono);
    font-size: 0.52rem;
    line-height: 1.02;
  }

  .swatch-row { display: flex; gap: 6px; }

  .scrap-swatch {
    padding: 4px 10px;
    border: 1px solid rgba(44, 30, 18, 0.45);
    font-size: 0.72rem;
    text-transform: capitalize;
    cursor: pointer;
  }

  .scrap-swatch.ochre { background: #e2c894; }
  .scrap-swatch.blush { background: #e0b8ae; }
  .scrap-swatch.sage { background: #c4d0b6; }
  .scrap-swatch.indigo { background: #bcc8d4; }
  .scrap-swatch.selected { outline: 2px solid var(--vermilion); }

  .voice-ascii-preview {
    font-family: var(--font-mono);
    font-size: 1.15rem;
    letter-spacing: 0.12em;
    color: var(--vermilion);
    padding: 12px;
    border: 1.2px solid rgba(44, 30, 18, 0.4);
    text-align: center;
  }

  .inbook-brush-pad {
    width: 100%;
    height: 170px;
    background: rgba(242, 229, 200, 0.78);
    border: 1.4px solid #241810;
    cursor: crosshair;
  }

  .ritual-stack {
    display: flex;
    flex-direction: column;
    gap: 10px;
    overflow-y: auto;
  }

  .ritual-scrap {
    border: 1.2px solid rgba(44, 30, 18, 0.36);
    background: rgba(235, 220, 188, 0.4);
    padding: 9px 11px;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .ritual-scrap.burn { border-color: rgba(155, 41, 30, 0.62); }
  .ritual-scrap strong { font-family: var(--font-brush); font-size: 0.92rem; }
  .ritual-scrap p { margin: 0; font-size: 0.72rem; color: var(--ink-muted); line-height: 1.38; }
  .wipe-row { display: flex; align-items: center; gap: 6px; font-size: 0.72rem; accent-color: var(--vermilion); }

  .index-list,
  .palette-stack {
    flex: 1;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .index-row,
  .palette-opt {
    text-align: left;
    background: rgba(236, 222, 190, 0.45);
    border: 1.2px solid rgba(44, 30, 18, 0.34);
    padding: 8px 10px;
    color: var(--ink-primary);
    font-family: var(--font-serif);
    display: flex;
    align-items: center;
    gap: 10px;
    cursor: pointer;
  }

  .index-row.active,
  .palette-opt.selected {
    border-color: var(--vermilion);
    background: rgba(155, 41, 30, 0.09);
  }

  .row-date { font-family: var(--font-mono); font-size: 0.65rem; color: var(--ink-muted); }
  .row-title { flex: 1; font-family: var(--font-brush); font-size: 0.92rem; }
  .row-pin { color: var(--vermilion); }
  .index-row.hit p { margin: 3px 0 0; font-size: 0.72rem; color: var(--ink-muted); }

  .palette-swatch {
    width: 60px;
    height: 44px;
    border: 1.5px solid;
    display: grid;
    place-items: center;
    font-family: var(--font-brush);
    font-size: 0.88rem;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .palette-meta { display: flex; flex-direction: column; gap: 2px; }
  .palette-meta strong { font-family: var(--font-brush); font-size: 0.96rem; font-weight: 400; }
  .palette-meta small { font-size: 0.7rem; color: var(--ink-muted); }

  .scene-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
  }

  .scene-btn {
    text-align: left;
    background: rgba(236, 222, 190, 0.5);
    border: 1.2px solid rgba(44, 30, 18, 0.35);
    padding: 6px 8px;
    color: var(--ink-primary);
    font-family: var(--font-serif);
    font-size: 0.74rem;
    display: flex;
    align-items: center;
    gap: 6px;
    cursor: pointer;
  }

  .scene-btn.selected {
    border-color: var(--vermilion);
    background: rgba(155, 41, 30, 0.1);
    color: var(--vermilion);
    font-weight: 700;
  }

  .sc-kanji { font-family: var(--font-brush); }
</style>
