<script lang="ts">
  /**
   * Clean Book-Only Writing Spread Overlay locked directly over the real Three.js 3D arched pages.
   * ZERO right-side tab stack! ZERO hard flat slab borders!
   * Only 3 quiet physical cues:
   *   1. Top-left quiet whisper: Shelf / Fold Cover
   *   2. Top-center Crimson Silk Ribbon: Index & Search popup
   *   3. Bottom-right 朱 Workshop seal: Floating Workshop popup (Stamps, Etch, Paper/Ink, Rituals)
   */
  import {
    closeWindow,
    convertPhotoToAscii,
    minimizeWindow,
    startDragWindow,
    type AddAttachmentRequest,
    type Book,
    type BookTheme,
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
  import { intensityToPetals, petalsToIntensity, stampForEmotion } from '../lib/edoStamps';
  import type { AsciiRenderMode } from '../lib/gpuAsciiEngine';
  import type { PageTurnSnapshot, ProjectedSpreadRect } from '../lib/sutra3dScene';
  import { BOOK_THEMES, SCENE_CATALOG, themeCssVars } from '../lib/themes';
  import AsciiStampPlate from './AsciiStampPlate.svelte';
  import HankoSeal from './HankoSeal.svelte';
  import RibbonIndexPopup from './RibbonIndexPopup.svelte';
  import SumiAsciiCanvas from './SumiAsciiCanvas.svelte';
  import WorkshopPopup, { type WorkshopTab } from './WorkshopPopup.svelte';

  interface Props {
    book: Book;
    spreads: SpreadBundle[];
    currentIndex: number;
    asciiMode: AsciiRenderMode;
    saveStatus: 'saved' | 'saving' | 'dirty';
    projectedRect: ProjectedSpreadRect | null;
    isTurning: boolean;
    onChangeAsciiMode: (mode: AsciiRenderMode) => void;
    onSelectIndex: (index: number) => void;
    onTriggerFlip: (dir: 'next' | 'prev', snapshot: PageTurnSnapshot) => void;
    onDragFlip: (dir: 'next' | 'prev', progress: number, snapshot: PageTurnSnapshot) => void;
    onEndDragFlip: (commit: boolean) => void;
    onUpdateEntry: (entry: SpreadEntry) => void;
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
    projectedRect,
    isTurning,
    onChangeAsciiMode,
    onSelectIndex,
    onTriggerFlip,
    onDragFlip,
    onEndDragFlip,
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

  let workshopOpen = $state(false);
  let workshopTab = $state<WorkshopTab>('stamps');
  let indexOpen = $state(false);
  let flapOpen = $state(false);
  let soundOn = $state(isSoundEnabled());
  let dragOverSide = $state<SpreadSide | null>(null);

  // Edge drag page-curl state
  let overlayEl = $state<HTMLDivElement | null>(null);
  let draggingDir = $state<'next' | 'prev' | null>(null);
  let dragProgress = $state(0);

  const palette = $derived(BOOK_THEMES[book.theme]);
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

  const stampedEmotions = $derived(
    (currentEntry?.emotions ?? []).map((emo, idx) => ({
      emo,
      idx,
      meta: stampForEmotion(emo.kind),
    })),
  );

  const isTimeCapsuleLocked = $derived.by(() => {
    const unlockAt = currentEntry?.time_capsule_unlock_at;
    if (!unlockAt) return false;
    return Date.parse(unlockAt) > Date.now();
  });

  const TALLY = ['一', '二', '三', '四', '五'];

  function makeSnapshot(): PageTurnSnapshot {
    return {
      title: currentEntry?.title ?? '',
      date: currentEntry?.entry_date ?? '',
      excerpt: currentEntry?.day_narrative ?? '',
      truthExcerpt: currentEntry?.truth_narrative ?? '',
      paperHex: palette.paperBase,
      inkHex: palette.inkPrimary,
      vermilionHex: palette.vermilion,
    };
  }

  function patchEntry(patch: Partial<SpreadEntry>) {
    if (!currentEntry) return;
    onUpdateEntry({ ...currentEntry, ...patch });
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

  function updateContinuationPage(idx: number, body: string) {
    if (!currentEntry) return;
    const next = currentEntry.extra_pages.map((p, i) => (i === idx ? { ...p, body } : p));
    patchEntry({ extra_pages: next });
  }

  function openWorkshop(tab: WorkshopTab = 'stamps') {
    playPaperTurnSound();
    workshopTab = tab;
    workshopOpen = true;
  }

  function triggerFlip(dir: 'next' | 'prev') {
    if (isTurning) return;
    if (dir === 'prev' && !canGoPrev) return;
    if (dir === 'next' && !canGoNext) return;
    flapOpen = false;
    playPaperTurnSound();
    onTriggerFlip(dir, makeSnapshot());
  }

  function startEdgeDrag(dir: 'next' | 'prev', e: PointerEvent) {
    if (dir === 'next' && !canGoNext) return;
    if (dir === 'prev' && !canGoPrev) return;
    draggingDir = dir;
    dragProgress = 0.05;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    onDragFlip(dir, dragProgress, makeSnapshot());
  }

  function moveEdgeDrag(e: PointerEvent) {
    if (!draggingDir || !overlayEl) return;
    const rect = overlayEl.getBoundingClientRect();
    const raw =
      draggingDir === 'next'
        ? (rect.right - e.clientX) / Math.max(1, rect.width)
        : (e.clientX - rect.left) / Math.max(1, rect.width);
    dragProgress = Math.max(0.03, Math.min(0.96, raw));
    onDragFlip(draggingDir, dragProgress, makeSnapshot());
  }

  function endEdgeDrag() {
    if (!draggingDir) return;
    const commit = dragProgress > 0.3;
    draggingDir = null;
    if (commit) {
      flapOpen = false;
      playPaperTurnSound();
    }
    onEndDragFlip(commit);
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
      edge_boost: 0.48,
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

  function toggleSound() {
    soundOn = !soundOn;
    setSoundEnabled(soundOn);
    if (soundOn) playPaperTurnSound();
  }

  function handleKeydown(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      workshopOpen = !workshopOpen;
      return;
    }
    if (e.key === 'Escape') {
      workshopOpen = false;
      indexOpen = false;
      return;
    }
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || workshopOpen || indexOpen) return;
    if (e.key === 'ArrowLeft') triggerFlip('prev');
    if (e.key === 'ArrowRight') triggerFlip('next');
  }

  function toKanjiNumber(num: number): string {
    const digits = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
    return digits[num] ?? String(num);
  }

  const boxStyle = $derived(
    projectedRect
      ? `left: ${projectedRect.left}px; top: ${projectedRect.top}px; width: ${projectedRect.width}px; height: ${projectedRect.height}px;`
      : 'left: 50%; top: 50%; width: min(1040px, 90vw); height: min(700px, 86vh); transform: translate(-50%, -50%);',
  );
</script>

<svelte:window onkeydown={handleKeydown} />

{#if currentEntry && currentSummary}
  <!-- Locked pixel-perfect onto the Three.js 3D arched open book! Transparent so real 3D lighting shows through! -->
  <div
    bind:this={overlayEl}
    class={['spread-overlay', isTurning && 'turning', !projectedRect && 'fallback-paper']}
    style="{themeCssVars(palette)}; {boxStyle}"
  >
    <!-- Whisper-Quiet Upper Margin Navigation (Shelf / Fold Cover / Ribbon Index / Window Controls) -->
    <div class="top-margin-bar">
      <div class="top-left-links">
        <button type="button" class="quiet-ink-btn" onclick={onOpenShelf} aria-label="Library Shelf">
          ← Shelf
        </button>
        <span class="ink-sep">·</span>
        <button type="button" class="quiet-ink-btn" onclick={onCloseCover} aria-label="Fold Cover">
          Fold Cover
        </button>
      </div>

      <!-- Crimson Silk Ribbon Bookmark (opens Index & FTS5 Search popup!) -->
      <button
        type="button"
        class={['silk-ribbon-btn', currentEntry.is_bookmarked && 'pinned']}
        onclick={() => {
          playPaperTurnSound();
          indexOpen = true;
        }}
        title="Open Volume Index & Search"
        aria-label="Open Index and Search"
      >
        <span>栞</span>
        <small>Index · Search</small>
      </button>

      <div class="top-right-links">
        <span class="save-whisper">
          {saveStatus === 'saving' ? 'Inking…' : saveStatus === 'dirty' ? 'Wet ink' : 'Saved'}
        </span>
        <button
          type="button"
          class="quiet-dot"
          onclick={() => onToggleBookmark(currentEntry.id, !currentEntry.is_bookmarked)}
          title={currentEntry.is_bookmarked ? 'Unpin bookmark' : 'Pin bookmark'}
          aria-label="Toggle silk bookmark"
        >
          {currentEntry.is_bookmarked ? '★' : '☆'}
        </button>
        <button type="button" class="quiet-dot" onclick={toggleSound} aria-label="Toggle sound">
          {soundOn ? '♪' : '✕'}
        </button>
        <button
          type="button"
          class="quiet-dot drag"
          onpointerdown={() => void startDragWindow()}
          aria-label="Drag book"
          title="Drag book"
        >
          ✥
        </button>
        <button type="button" class="quiet-dot" onclick={() => void minimizeWindow()} aria-label="Minimize">−</button>
        <button type="button" class="quiet-dot close" onclick={() => void closeWindow()} aria-label="Close">×</button>
      </div>
    </div>

    <div class="pages-grid">
      <!-- LEFT PAGE: 昼 THE DAY -->
      <section
        class={['page-leaf left', dragOverSide === 'left_day' && 'drop-target']}
        aria-label="Left Page: The Day"
        ondragover={(e) => {
          e.preventDefault();
          dragOverSide = 'left_day';
        }}
        ondragleave={() => (dragOverSide = null)}
        ondrop={(e) => void handleFileDrop('left_day', e)}
      >
        <header class="page-head">
          <div class="head-id">
            <span class="day-seal">昼</span>
            <div>
              <time class="page-date">{currentEntry.entry_date}</time>
              <span class="page-sub">WHAT HAPPENED</span>
            </div>
          </div>

          <div class="head-right">
            <div class="ascii-mode-pills" role="group" aria-label="ASCII Render Mode">
              <button type="button" class={['mode-pill', asciiMode === 'braille' && 'active']} onclick={() => onChangeAsciiMode('braille')}>
                Braille 8×
              </button>
              <button type="button" class={['mode-pill', asciiMode === 'directional' && 'active']} onclick={() => onChangeAsciiMode('directional')}>
                ASCII
              </button>
              <button type="button" class={['mode-pill', asciiMode === 'kanji' && 'active']} onclick={() => onChangeAsciiMode('kanji')}>
                漢字 Wash
              </button>
            </div>
            {#if currentEntry.hanko_stamp}
              <button type="button" class="hanko-btn-inline" onclick={() => openWorkshop('stamps')} title="Open Workshop">
                <HankoSeal glyph={currentEntry.hanko_stamp.glyph} size={34} />
              </button>
            {/if}
          </div>
        </header>

        <!-- High-Render Living WebGL2 Sumi-e ASCII Plate -->
        <div class="sumi-plate">
          <SumiAsciiCanvas
            scene={activeScene}
            theme={book.theme}
            mode={asciiMode}
            intensity={currentSummary.scene_intensity}
            densityScale={1.08}
            paused={isTurning}
            ariaLabel={`${activeSceneMeta.name} Sumi-e ASCII art`}
          />
          <span class="plate-label">{activeSceneMeta.kanji} · {activeSceneMeta.name}</span>
        </div>

        {#if currentEntry.burned_at}
          <div class="ash-state">
            <span>灰</span>
            <p>This leaf was offered to the Impermanence Burn Ritual.</p>
          </div>
        {:else if isTimeCapsuleLocked}
          <div class="ash-state">
            <span>封</span>
            <p>Time Capsule sealed until {currentEntry.time_capsule_unlock_at?.slice(0, 10)}.</p>
          </div>
        {:else}
          <input
            type="text"
            class="title-brush"
            value={currentEntry.title}
            placeholder="Brush a title for this day…"
            oninput={(e) => patchEntry({ title: e.currentTarget.value })}
          />

          <div class="page-scroll">
            <textarea
              class="ruled-prose"
              value={currentEntry.day_narrative}
              placeholder="Write what happened today… Drag any photo onto the page to etch it into heavy Sumi-ink ASCII."
              oninput={(e) => patchEntry({ day_narrative: e.currentTarget.value })}
            ></textarea>

            {#if leftAttachments.length > 0}
              <div class="scrap-stack">
                {#each leftAttachments as att (att.id)}
                  {#if att.kind === 'photo_ascii_polaroid'}
                    <figure class="ascii-polaroid">
                      <button type="button" class="scrap-rm" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                      <pre>{att.ascii_payload}</pre>
                      <figcaption>{att.title}</figcaption>
                    </figure>
                  {:else if att.kind === 'margin_note'}
                    <aside class={['margin-slip', att.title || 'ochre']}>
                      <button type="button" class="scrap-rm" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                      <p>{att.ascii_payload}</p>
                    </aside>
                  {:else if att.kind === 'voice_memo'}
                    <div class="voice-strip">
                      <span>♪ {att.title}</span>
                      <code>{att.ascii_payload}</code>
                      <small>{((att.duration_ms ?? 0) / 1000).toFixed(1)}s</small>
                      <button type="button" class="scrap-rm inline" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                    </div>
                  {:else if att.kind === 'ink_doodle' && att.blob_ref}
                    <figure class="sketch-frame">
                      <button type="button" class="scrap-rm" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                      <img src={att.blob_ref} alt={att.title} />
                      <figcaption>{att.title}</figcaption>
                    </figure>
                  {/if}
                {/each}
              </div>
            {/if}

            {#each currentEntry.extra_pages as extra, idx (extra.page_number)}
              <div class="extra-leaf">
                <span>Overflow Leaf #{extra.page_number}</span>
                <textarea
                  class="ruled-prose compact"
                  value={extra.body}
                  placeholder="Continue on this stitched leaf…"
                  oninput={(e) => updateContinuationPage(idx, e.currentTarget.value)}
                ></textarea>
              </div>
            {/each}
          </div>
        {/if}

        <footer class="page-foot">
          <button
            type="button"
            class="flip-btn"
            disabled={!canGoPrev}
            onclick={() => triggerFlip('prev')}
            aria-label="Flip to previous spread"
          >
            ← Previous Folio
          </button>
          <span class="folio-kanji">第{toKanjiNumber(currentIndex + 1)}葉</span>
        </footer>

        {#if canGoPrev}
          <div
            class="curl-hotspot left"
            role="presentation"
            onpointerdown={(e) => startEdgeDrag('prev', e)}
            onpointermove={moveEdgeDrag}
            onpointerup={endEdgeDrag}
            onpointercancel={endEdgeDrag}
            title="Drag right to flip back"
          ></div>
        {/if}
      </section>

      <!-- Subtle Soft Center Spine Gutter (transparent so 3D book curve shines through) -->
      <div class="center-gutter" aria-hidden="true"></div>

      <!-- RIGHT PAGE: 心 THE TRUTH (Ultra-High-Render Dual-Tone Braille-ASCII Stamps + Reflection) -->
      <section
        class={['page-leaf right', dragOverSide === 'right_truth' && 'drop-target']}
        aria-label="Right Page: The Truth"
        ondragover={(e) => {
          e.preventDefault();
          dragOverSide = 'right_truth';
        }}
        ondragleave={() => (dragOverSide = null)}
        ondrop={(e) => void handleFileDrop('right_truth', e)}
      >
        <header class="page-head">
          <div class="head-id">
            <span class="day-seal truth">心</span>
            <div>
              <strong class="page-date">How It Actually Felt</strong>
              <span class="page-sub">
                ENERGY {currentEntry.energy_level ?? 50} · CALM {currentEntry.calm_level ?? 50}
              </span>
            </div>
          </div>

          <button type="button" class="workshop-trigger" onclick={() => openWorkshop('stamps')}>
            朱 Workshop
          </button>
        </header>

        <!-- Stamped Ultra-High-Render Dual-Tone Braille-ASCII Woodblocks -->
        <div class="stamps-band" aria-label="Stamped Braille-ASCII woodblock feelings">
          {#if stampedEmotions.length === 0}
            <button type="button" class="empty-stamp-cta" onclick={() => openWorkshop('stamps')}>
              Open <b>朱 Workshop</b> to stamp high-render woodblock feelings onto this page…
            </button>
          {:else}
            {#each stampedEmotions as item (`${item.emo.kind}-${item.emo.label ?? ''}-${item.idx}`)}
              <div class="page-stamp" style="--tilt: {item.meta.tiltDeg}deg;">
                <button
                  type="button"
                  class="rm-stamp"
                  onclick={() => removeEmotionStamp(item.idx)}
                  aria-label={`Remove ${item.emo.label ?? item.meta.label}`}
                >
                  ×
                </button>
                <AsciiStampPlate
                  stamp={item.meta.stamp}
                  sealChar={item.meta.sealChar}
                  inkColor={palette.inkPrimary}
                  accentColor={palette.vermilion}
                  size="page"
                />
                <span class="stamp-caption">{item.emo.label ?? item.meta.label}</span>
                <div class="tally-row">
                  {#each [1, 2, 3, 4, 5] as p (p)}
                    <button
                      type="button"
                      class={['tally-mark', intensityToPetals(item.emo.intensity) >= p && 'lit']}
                      onclick={() => setEmotionPetals(item.idx, p)}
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
          <div class="page-scroll">
            <textarea
              class="ruled-prose truth"
              value={currentEntry.truth_narrative}
              placeholder="Write what stayed beneath the surface…"
              oninput={(e) => patchEntry({ truth_narrative: e.currentTarget.value })}
            ></textarea>

            {#if rightAttachments.length > 0}
              <div class="scrap-stack">
                {#each rightAttachments as att (att.id)}
                  {#if att.kind === 'photo_ascii_polaroid'}
                    <figure class="ascii-polaroid">
                      <button type="button" class="scrap-rm" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                      <pre>{att.ascii_payload}</pre>
                      <figcaption>{att.title}</figcaption>
                    </figure>
                  {:else if att.kind === 'margin_note'}
                    <aside class={['margin-slip', att.title || 'blush']}>
                      <button type="button" class="scrap-rm" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                      <p>{att.ascii_payload}</p>
                    </aside>
                  {:else if att.kind === 'voice_memo'}
                    <div class="voice-strip">
                      <span>♪ {att.title}</span>
                      <code>{att.ascii_payload}</code>
                      <small>{((att.duration_ms ?? 0) / 1000).toFixed(1)}s</small>
                      <button type="button" class="scrap-rm inline" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                    </div>
                  {:else if att.kind === 'ink_doodle' && att.blob_ref}
                    <figure class="sketch-frame">
                      <button type="button" class="scrap-rm" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                      <img src={att.blob_ref} alt={att.title} />
                      <figcaption>{att.title}</figcaption>
                    </figure>
                  {/if}
                {/each}
              </div>
            {/if}
          </div>

          {#if currentEntry.sealed_flap !== null}
            <div class="secret-flap">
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
                  class="flap-in"
                  rows="2"
                  value={currentEntry.sealed_flap}
                  oninput={(e) => patchEntry({ sealed_flap: e.currentTarget.value })}
                ></textarea>
              {/if}
            </div>
          {/if}

          <div class="body-line">
            <span>身 Body</span>
            <input
              type="text"
              value={currentEntry.body_feel}
              placeholder="Where did today settle in your body?"
              oninput={(e) => patchEntry({ body_feel: e.currentTarget.value })}
            />
          </div>

          {#if currentEntry.tags.length > 0}
            <div class="tag-strip">
              {#each currentEntry.tags as tag (tag)}
                <span>#{tag}</span>
              {/each}
            </div>
          {/if}
        {/if}

        <footer class="page-foot">
          <span class="folio-num">{currentIndex + 1} / {spreads.length}</span>
          <div class="foot-right">
            <button type="button" class="flip-btn" disabled={!canGoNext} onclick={() => triggerFlip('next')} aria-label="Flip to next spread">
              Next Folio →
            </button>
          </div>
        </footer>

        {#if canGoNext}
          <div
            class="curl-hotspot right"
            role="presentation"
            onpointerdown={(e) => startEdgeDrag('next', e)}
            onpointermove={moveEdgeDrag}
            onpointerup={endEdgeDrag}
            onpointercancel={endEdgeDrag}
            title="Drag left to turn page"
          ></div>
        {/if}
      </section>
    </div>
  </div>

  <!-- Floating Workshop Popup (pops up right over the open book!) -->
  <WorkshopPopup
    open={workshopOpen}
    initialTab={workshopTab}
    entry={currentEntry}
    activeTheme={book.theme}
    {palette}
    {asciiMode}
    {activeScene}
    onClose={() => (workshopOpen = false)}
    onPatchEntry={patchEntry}
    {onAddAttachment}
    {onBurnEntry}
    {onChangeTheme}
    {onChangeAsciiMode}
  />

  <!-- Silk Ribbon Index & FTS5 Search Popup -->
  <RibbonIndexPopup
    open={indexOpen}
    {spreads}
    {currentIndex}
    onClose={() => (indexOpen = false)}
    {onSelectIndex}
    {onNewSpread}
    {onSearch}
  />
{/if}

<style>
  .spread-overlay {
    position: fixed;
    z-index: 15;
    display: flex;
    flex-direction: column;
    color: var(--ink-primary);
    transition: opacity 0.2s ease;
    pointer-events: auto;
  }

  .spread-overlay.turning {
    opacity: 0;
    pointer-events: none;
  }

  /* Vitest / non-WebGL graceful fallback paper */
  .spread-overlay.fallback-paper {
    background-color: var(--paper-base);
    background-image: url('/assets/materials/soft_washi_albedo.jpg');
    background-size: cover;
    border-radius: 4px;
    box-shadow: 0 22px 50px rgba(20, 14, 9, 0.32);
  }

  .top-margin-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 18px 2px;
    min-height: 28px;
  }

  .top-left-links,
  .top-right-links {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .quiet-ink-btn {
    background: none;
    border: none;
    padding: 2px 5px;
    color: var(--ink-muted);
    font-family: var(--font-brush);
    font-size: 0.72rem;
    cursor: pointer;
    opacity: 0.85;
  }

  .quiet-ink-btn:hover { color: var(--vermilion); opacity: 1; }
  .ink-sep { color: var(--ink-mist); font-size: 0.7rem; }

  .silk-ribbon-btn {
    background: #9c2d22;
    color: #f8ecd6;
    border: none;
    border-radius: 0 0 4px 4px;
    padding: 3px 11px 5px;
    margin-top: -10px;
    display: flex;
    align-items: center;
    gap: 6px;
    font-family: var(--font-brush);
    font-size: 0.76rem;
    cursor: pointer;
    box-shadow: 0 4px 10px rgba(24, 10, 6, 0.28);
    transition: transform 0.16s ease;
  }

  .silk-ribbon-btn small { font-family: var(--font-serif); font-size: 0.62rem; opacity: 0.92; }
  .silk-ribbon-btn:hover { transform: translateY(2px); }

  .save-whisper { font-family: var(--font-mono); font-size: 0.56rem; color: var(--ink-mist); margin-right: 4px; }

  .quiet-dot {
    width: 20px;
    height: 20px;
    border: 1px solid rgba(56, 40, 26, 0.22);
    border-radius: 3px;
    background: rgba(255, 250, 240, 0.45);
    color: var(--ink-muted);
    font-size: 0.68rem;
    display: grid;
    place-items: center;
    cursor: pointer;
  }

  .quiet-dot.drag { cursor: grab; }
  .quiet-dot.close:hover { background: var(--vermilion); color: #fff; border-color: var(--vermilion); }

  .pages-grid {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: 1fr 24px 1fr;
    padding: 6px 16px 14px;
  }

  .page-leaf {
    position: relative;
    min-width: 0;
    min-height: 0;
    padding: 8px 16px 6px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    overflow: hidden;
  }

  .page-leaf.drop-target { outline: 2px dashed var(--vermilion); outline-offset: -4px; }

  .center-gutter {
    background: linear-gradient(
      90deg,
      rgba(44, 30, 18, 0) 0%,
      rgba(38, 24, 12, 0.16) 46%,
      rgba(26, 16, 8, 0.24) 50%,
      rgba(38, 24, 12, 0.14) 54%,
      rgba(44, 30, 18, 0) 100%
    );
    pointer-events: none;
  }

  .page-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .head-id { display: flex; align-items: center; gap: 8px; }

  .day-seal {
    width: 26px;
    height: 26px;
    border: 1.4px solid var(--ink-primary);
    border-radius: 2px;
    display: grid;
    place-items: center;
    font-family: var(--font-brush);
    font-size: 0.96rem;
  }

  .day-seal.truth { border-color: var(--vermilion); color: var(--vermilion); }

  .page-date { display: block; font-family: var(--font-brush); font-size: 1rem; font-weight: 400; }
  .page-sub { display: block; font-family: var(--font-mono); font-size: 0.54rem; letter-spacing: 0.14em; color: var(--ink-muted); }

  .head-right { display: flex; align-items: center; gap: 7px; }

  .ascii-mode-pills {
    display: inline-flex;
    border: 1px solid rgba(56, 40, 26, 0.28);
    border-radius: 3px;
    background: rgba(255, 250, 240, 0.45);
    overflow: hidden;
  }

  .mode-pill {
    border: none;
    background: transparent;
    color: var(--ink-muted);
    font-family: var(--font-mono);
    font-size: 0.56rem;
    padding: 3px 6px;
    cursor: pointer;
  }

  .mode-pill.active { background: #2b1f16; color: #f6ebd6; }
  .hanko-btn-inline { appearance: none; background: none; border: none; padding: 0; cursor: pointer; }

  .workshop-trigger {
    background: rgba(166, 51, 38, 0.1);
    border: 1.2px solid var(--vermilion);
    border-radius: 3px;
    color: var(--vermilion);
    font-family: var(--font-brush);
    font-size: 0.78rem;
    padding: 4px 11px;
    cursor: pointer;
    transition: background 0.14s ease, color 0.14s ease;
  }

  .workshop-trigger:hover { background: var(--vermilion); color: #f8eedb; }

  /* ZERO border / ZERO opaque sticker box: transparent ink blends natively into the lit 3D Washi page! */
  .sumi-plate {
    position: relative;
    height: 160px;
    flex-shrink: 0;
    border: none;
    background: transparent;
    overflow: hidden;
  }

  .plate-label {
    position: absolute;
    right: 4px;
    bottom: 2px;
    font-family: var(--font-brush);
    font-size: 0.64rem;
    color: var(--ink-muted);
    background: transparent;
    border: none;
    padding: 0 3px;
    opacity: 0.85;
  }

  .title-brush {
    flex: 0 0 auto;
    width: 100%;
    border: none;
    border-bottom: 1px dashed rgba(56, 40, 26, 0.24);
    padding: 2px 0 4px;
    background: transparent;
    color: var(--ink-primary);
    font-family: var(--font-brush);
    font-size: 1.3rem;
    outline: none;
    user-select: text;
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

  .ruled-prose {
    width: 100%;
    min-height: 135px;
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
    font-size: 0.88rem;
    line-height: 28px;
    user-select: text;
  }

  .ruled-prose.truth { min-height: 155px; }
  .ruled-prose.compact { min-height: 76px; }

  .stamps-band {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    flex-wrap: wrap;
    min-height: 108px;
    padding: 2px 0 8px;
    border-bottom: 1px dashed rgba(56, 40, 26, 0.22);
  }

  .empty-stamp-cta {
    width: 100%;
    padding: 16px 12px;
    background: transparent;
    border: 1px dashed rgba(166, 51, 38, 0.36);
    border-radius: 3px;
    color: var(--ink-muted);
    font-family: var(--font-serif);
    font-size: 0.78rem;
    cursor: pointer;
  }

  .page-stamp {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    transform: rotate(var(--tilt, 0deg));
  }

  .stamp-caption { font-family: var(--font-brush); font-size: 0.72rem; color: var(--ink-primary); }
  .tally-row { display: flex; gap: 2px; }
  .tally-mark { border: none; background: transparent; color: rgba(166, 51, 38, 0.28); font-family: var(--font-brush); font-size: 0.64rem; padding: 0 2px; cursor: pointer; }
  .tally-mark.lit { color: var(--vermilion); font-weight: 700; }

  .rm-stamp {
    position: absolute;
    top: -5px;
    right: -5px;
    width: 16px;
    height: 16px;
    border: 1px solid rgba(56, 40, 26, 0.36);
    border-radius: 50%;
    background: #f3ead6;
    font-size: 0.66rem;
    line-height: 1;
    cursor: pointer;
    opacity: 0;
    z-index: 3;
  }

  .page-stamp:hover .rm-stamp { opacity: 1; }

  .scrap-stack { display: flex; flex-direction: column; gap: 7px; }
  .ascii-polaroid, .sketch-frame { position: relative; margin: 0; padding: 6px 4px; background: transparent; border-top: 1px dashed rgba(56, 40, 26, 0.28); border-bottom: 1px dashed rgba(56, 40, 26, 0.28); }
  .ascii-polaroid pre { margin: 0; font-family: var(--font-mono); font-size: 0.44rem; line-height: 1.02; overflow: hidden; }
  .sketch-frame img { display: block; width: 100%; max-height: 110px; object-fit: contain; }
  .ascii-polaroid figcaption, .sketch-frame figcaption { margin-top: 3px; text-align: center; font-family: var(--font-brush); font-size: 0.72rem; color: var(--ink-muted); }

  .margin-slip { position: relative; padding: 6px 22px 6px 10px; border-left: 3px solid var(--vermilion); font-size: 0.76rem; border-radius: 0 2px 2px 0; }
  .margin-slip.ochre { background: rgba(235, 215, 173, 0.62); }
  .margin-slip.blush { background: rgba(232, 199, 190, 0.62); }
  .margin-slip.sage { background: rgba(210, 220, 196, 0.62); }
  .margin-slip.indigo { background: rgba(202, 212, 222, 0.62); }
  .margin-slip p { margin: 0; }

  .voice-strip { display: flex; align-items: center; gap: 7px; padding: 5px 8px; background: rgba(255, 250, 240, 0.56); border: 1px solid rgba(56, 40, 26, 0.25); font-size: 0.7rem; }
  .voice-strip code { flex: 1; color: var(--vermilion); font-family: var(--font-mono); }

  .scrap-rm { position: absolute; top: 3px; right: 4px; background: none; border: none; color: var(--ink-muted); cursor: pointer; }
  .scrap-rm.inline { position: static; }

  .extra-leaf { padding-top: 6px; border-top: 1px dashed var(--paper-rule); }
  .extra-leaf span { font-family: var(--font-mono); font-size: 0.58rem; color: var(--vermilion); }

  .secret-flap { border: 1px dashed rgba(166, 51, 38, 0.45); background: rgba(166, 51, 38, 0.05); border-radius: 3px; padding: 5px 8px; }
  .flap-toggle { background: none; border: none; padding: 0; color: var(--vermilion); font-family: var(--font-brush); font-size: 0.76rem; cursor: pointer; }
  .flap-in { width: 100%; margin-top: 4px; border: none; background: transparent; color: var(--ink-primary); font-family: var(--font-serif); font-style: italic; font-size: 0.78rem; resize: none; outline: none; user-select: text; }

  .body-line { display: flex; align-items: center; gap: 8px; padding-top: 4px; border-top: 1px solid var(--paper-rule); }
  .body-line span { font-family: var(--font-brush); font-size: 0.74rem; color: var(--ink-muted); white-space: nowrap; }
  .body-line input { flex: 1; border: none; background: transparent; color: var(--ink-primary); font-family: var(--font-serif); font-size: 0.78rem; outline: none; user-select: text; }

  .tag-strip { display: flex; gap: 6px; flex-wrap: wrap; font-family: var(--font-mono); font-size: 0.6rem; color: var(--ink-muted); }

  .page-foot {
    margin-top: auto;
    padding-top: 4px;
    border-top: 1px solid var(--paper-rule);
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 0.72rem;
    color: var(--ink-muted);
  }

  .flip-btn { background: none; border: none; color: var(--ink-primary); font-family: var(--font-brush); font-size: 0.8rem; cursor: pointer; }
  .flip-btn:disabled { opacity: 0.34; cursor: default; }
  .folio-kanji { font-family: var(--font-brush); }

  .ash-state { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; text-align: center; color: var(--ink-muted); }
  .ash-state span { font-family: var(--font-brush); font-size: 2rem; color: var(--vermilion); }

  .curl-hotspot { position: absolute; top: 30px; bottom: 32px; width: 22px; z-index: 6; cursor: grab; }
  .curl-hotspot.left { left: 0; }
  .curl-hotspot.right { right: 0; }
</style>
