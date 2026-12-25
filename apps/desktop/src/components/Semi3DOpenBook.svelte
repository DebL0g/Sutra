<script lang="ts">
  /**
   * SUTRA HD-2D Semi-3D Open Book Spread — Zero Lag, Zero ASCII, Zero Clunky Stamps/Workshop!
   *
   * - Authentic 2.5D depth: stepped multi-leaf paper stacks, subtle cloth/bronze board rim, shaded central gutter
   * - Snappy 260ms 2.5D curved-shadow page-turn animation (Arrow keys or Prev/Next buttons)
   * - Left Page: Blended Okami x Eastward woodblock illustration (click to pick any animal/wave!), title, ruled day prose, taped photo memories
   * - Right Page: 1-Click Everyday Mood Bar (Great / Good / Calm / Okay-ish / Tired / Not Good / Rough) with Edo animal icons,
   *               optional quick context chips, honest reflection, taped photos, and quiet 3-button bottom bar (+ Photo, Note Slip, ...)
   */
  import {
    closeWindow,
    minimizeWindow,
    startDragWindow,
    type AddAttachmentRequest,
    type Attachment,
    type Book,
    type BookTheme,
    type SearchHit,
    type SpreadBundle,
    type SpreadEntry,
    type SpreadSide,
  } from '../lib/bridge';
  import {
    isSoundEnabled,
    playHankoStampSound,
    playPaperTurnSound,
    setSoundEnabled,
  } from '../lib/edoAudio';
  import {
    EDO_ARTWORK_LIST,
    EDO_ARTWORKS,
    EVERYDAY_MOODS,
    getEntryCustomArt,
    moodFromEmotions,
    QUICK_CONTEXT_TAGS,
    setEntryCustomArt,
    type EdoArtId,
    type EverydayMoodSpec,
  } from '../lib/moods';
  import {
    fileToCompactDataUrl,
    type PhotoMemoryStyle,
  } from '../lib/photoMemories';
  import { BOOK_THEMES, COVER_FABRICS, themeCssVars } from '../lib/themes';
  import PhotoMemoryCard from './PhotoMemoryCard.svelte';
  import RibbonIndexPopup from './RibbonIndexPopup.svelte';

  interface Props {
    book: Book;
    spreads: SpreadBundle[];
    currentIndex: number;
    saveStatus: 'saved' | 'saving' | 'dirty';
    onSelectIndex: (index: number) => void;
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
    saveStatus,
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

  let indexOpen = $state(false);
  let artPickerOpen = $state(false);
  let notePopoverOpen = $state(false);
  let moreMenuOpen = $state(false);
  let flapOpen = $state(false);
  let soundOn = $state(isSoundEnabled());
  let dragOverSide = $state<SpreadSide | null>(null);
  let flippingDir = $state<'next' | 'prev' | null>(null);

  // Quick Note Slip popover state
  let noteText = $state('');
  let noteColor = $state<'ochre' | 'blush' | 'sage' | 'indigo'>('ochre');
  let noteSide = $state<SpreadSide>('left_day');

  // Photo picker & lightbox state
  let photoInputEl = $state<HTMLInputElement | null>(null);
  let photoTargetSide = $state<SpreadSide>('left_day');
  let lightboxAttachment = $state<Attachment | null>(null);

  // Per-entry custom artwork override tick
  let artVersion = $state(0);

  // Ritual state inside tiny "..." popover
  let capsuleDays = $state(30);
  let burnHardWipe = $state(true);

  const palette = $derived(BOOK_THEMES[book.theme]);
  const fabric = $derived(COVER_FABRICS[book.cover_fabric]);
  const themeList = Object.values(BOOK_THEMES);

  const currentBundle = $derived(spreads[currentIndex] ?? null);
  const currentEntry = $derived(currentBundle?.entry ?? null);

  const activeMood = $derived<EverydayMoodSpec>(
    moodFromEmotions(currentEntry?.emotions ?? []),
  );

  const activeArt = $derived.by(() => {
    void artVersion;
    const entryId = currentEntry?.id;
    const custom = entryId ? getEntryCustomArt(entryId) : null;
    const id: EdoArtId = custom ?? activeMood.artId;
    return EDO_ARTWORKS[id] ?? EDO_ARTWORKS.cat;
  });

  const leftPhotos = $derived(
    (currentBundle?.attachments ?? []).filter(
      (a) => a.side === 'left_day' && (a.kind === 'photo_ascii_polaroid' || a.kind === 'ink_doodle'),
    ),
  );
  const rightPhotos = $derived(
    (currentBundle?.attachments ?? []).filter(
      (a) => a.side === 'right_truth' && (a.kind === 'photo_ascii_polaroid' || a.kind === 'ink_doodle'),
    ),
  );
  const leftNotes = $derived(
    (currentBundle?.attachments ?? []).filter((a) => a.side === 'left_day' && a.kind === 'margin_note'),
  );
  const rightNotes = $derived(
    (currentBundle?.attachments ?? []).filter((a) => a.side === 'right_truth' && a.kind === 'margin_note'),
  );

  const canGoPrev = $derived(currentIndex > 0);
  const canGoNext = $derived(currentIndex < spreads.length - 1);

  const isTimeCapsuleLocked = $derived.by(() => {
    const unlockAt = currentEntry?.time_capsule_unlock_at;
    if (!unlockAt) return false;
    return Date.parse(unlockAt) > Date.now();
  });

  function patchEntry(patch: Partial<SpreadEntry>) {
    if (!currentEntry) return;
    onUpdateEntry({ ...currentEntry, ...patch });
  }

  function selectEverydayMood(mood: EverydayMoodSpec) {
    if (!currentEntry) return;
    playPaperTurnSound();
    patchEntry({
      emotions: [{ kind: mood.emotion, label: mood.label, intensity: 80 }],
    });
  }

  function toggleContextTag(tag: string) {
    if (!currentEntry) return;
    const exists = currentEntry.tags.includes(tag);
    patchEntry({
      tags: exists
        ? currentEntry.tags.filter((t) => t !== tag)
        : [...currentEntry.tags, tag],
    });
  }

  function chooseEntryArtwork(artId: EdoArtId) {
    if (!currentEntry) return;
    playPaperTurnSound();
    setEntryCustomArt(currentEntry.id, artId);
    artVersion += 1;
    artPickerOpen = false;
  }

  function flipPage(dir: 'next' | 'prev') {
    if (flippingDir) return;
    if (dir === 'prev' && !canGoPrev) return;
    if (dir === 'next' && !canGoNext) return;
    const target = dir === 'prev' ? currentIndex - 1 : currentIndex + 1;
    flapOpen = false;
    artPickerOpen = false;
    notePopoverOpen = false;
    moreMenuOpen = false;
    playPaperTurnSound();
    flippingDir = dir;
    setTimeout(() => {
      onSelectIndex(target);
      setTimeout(() => {
        flippingDir = null;
      }, 150);
    }, 130);
  }

  async function addPhotoFile(file: File, side: SpreadSide) {
    if (!currentEntry || !file.type.startsWith('image/')) return;
    const dataUrl = await fileToCompactDataUrl(file, 720);
    playHankoStampSound();
    await onAddAttachment({
      entry_id: currentEntry.id,
      kind: 'photo_ascii_polaroid',
      side,
      title: file.name.replace(/\.[^.]+$/, '') || 'Photo Memory',
      ascii_payload: 'polaroid',
      blob_ref: dataUrl,
    });
  }

  async function handlePhotoInputChange(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      await addPhotoFile(file, photoTargetSide);
      input.value = '';
    }
  }

  async function handleDrop(side: SpreadSide, e: DragEvent) {
    e.preventDefault();
    dragOverSide = null;
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith('image/')) {
      await addPhotoFile(file, side);
    }
  }

  async function handleWindowPaste(e: ClipboardEvent) {
    if (!currentEntry || indexOpen) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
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

  async function cyclePhotoStyle(att: Attachment, nextStyle: PhotoMemoryStyle) {
    if (!currentEntry || !att.blob_ref) return;
    playPaperTurnSound();
    await onDeleteAttachment(att.id);
    await onAddAttachment({
      entry_id: currentEntry.id,
      kind: att.kind,
      side: att.side,
      title: att.title,
      ascii_payload: nextStyle,
      blob_ref: att.blob_ref,
    });
  }

  async function pinNoteSlip() {
    const trimmed = noteText.trim();
    if (!trimmed || !currentEntry) return;
    playPaperTurnSound();
    await onAddAttachment({
      entry_id: currentEntry.id,
      kind: 'margin_note',
      side: noteSide,
      title: noteColor,
      ascii_payload: trimmed,
    });
    noteText = '';
    notePopoverOpen = false;
  }

  function toggleSecretFlap() {
    if (!currentEntry) return;
    playPaperTurnSound();
    if (currentEntry.sealed_flap !== null) {
      patchEntry({ sealed_flap: null });
    } else {
      patchEntry({ sealed_flap: 'Tucked privately beneath the page — excluded from search.' });
      flapOpen = true;
    }
    moreMenuOpen = false;
  }

  function sealTimeCapsule() {
    playHankoStampSound();
    const unlock = new Date(Date.now() + Math.max(1, capsuleDays) * 86_400_000).toISOString();
    patchEntry({ time_capsule_unlock_at: unlock });
    moreMenuOpen = false;
  }

  function toggleSound() {
    soundOn = !soundOn;
    setSoundEnabled(soundOn);
    if (soundOn) playPaperTurnSound();
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      indexOpen = false;
      artPickerOpen = false;
      notePopoverOpen = false;
      moreMenuOpen = false;
      lightboxAttachment = null;
      return;
    }
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || indexOpen || notePopoverOpen) return;
    if (e.key === 'ArrowLeft') flipPage('prev');
    if (e.key === 'ArrowRight') flipPage('next');
  }

  function toKanjiNumber(num: number): string {
    const digits = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
    return digits[num] ?? String(num);
  }
</script>

<svelte:window onkeydown={handleKeydown} onpaste={(e) => void handleWindowPaste(e)} />

<input
  bind:this={photoInputEl}
  type="file"
  accept="image/png,image/jpeg,image/webp,image/gif"
  class="hidden-file-input"
  onchange={(e) => void handlePhotoInputChange(e)}
/>

{#if currentEntry}
  <div
    class="semi3d-spread-stage"
    style="
      {themeCssVars(palette)};
      --board-col: {fabric.base};
      --spine-col: {fabric.spineTint};
    "
  >
    <!-- Semi-3D Floating Open Book Container (Pure Option A, 2.5D layered depth, zero Three.js lag!) -->
    <div class="semi3d-open-book">
      <div class="spread-contact-shadow" aria-hidden="true"></div>

      <!-- Subtle Cloth & Bronze Book Cover Rim Peeking Around Pages -->
      <span class="board-corner tl" aria-hidden="true"></span>
      <span class="board-corner tr" aria-hidden="true"></span>
      <span class="board-corner bl" aria-hidden="true"></span>
      <span class="board-corner br" aria-hidden="true"></span>

      <!-- Left & Right Stepped Multi-Leaf Deckle Paper Stacks -->
      <div class="leaf-stack left" aria-hidden="true"></div>
      <div class="leaf-stack right" aria-hidden="true"></div>

      <!-- Main Arched-Light Open Paper Spread -->
      <div class={['paper-spread', flippingDir && `flip-${flippingDir}`]}>
        <!-- Quiet Upper Margin Controls -->
        <div class="top-whisper-bar">
          <div class="tw-left">
            <button type="button" class="whisper-link" onclick={onOpenShelf} aria-label="Library Shelf">
              ← Shelf
            </button>
            <span class="tw-dot">·</span>
            <button type="button" class="whisper-link" onclick={onCloseCover} aria-label="Fold Cover">
              Close Book
            </button>
          </div>

          <!-- Hanging Crimson Silk Bookmark Ribbon -> Compact Index & Instant Search -->
          <button
            type="button"
            class="ribbon-bookmark"
            onclick={() => {
              playPaperTurnSound();
              indexOpen = true;
            }}
            aria-label="Open Index and Search"
          >
            <span>栞</span>
            <small>Index · Search</small>
          </button>

          <div class="tw-right">
            <span class="save-badge">
              {saveStatus === 'saving' ? 'Saving…' : saveStatus === 'dirty' ? 'Editing' : 'Saved'}
            </span>
            <button
              type="button"
              class="mini-ctrl"
              onclick={() => onToggleBookmark(currentEntry.id, !currentEntry.is_bookmarked)}
              aria-label="Toggle silk bookmark"
              title="Bookmark this entry"
            >
              {currentEntry.is_bookmarked ? '★' : '☆'}
            </button>
            <button type="button" class="mini-ctrl" onclick={toggleSound} aria-label="Toggle sound" title="Toggle sound">
              {soundOn ? '♪' : '✕'}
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
          <!-- LEFT PAGE: THE DAY -->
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
                aria-label="Change Edo Illustration"
              >
                {activeArt.kanji} · {activeArt.name} ▾
              </button>
            </header>

            <!-- Blended Transparent Okami x Eastward Woodblock Header Art (ZERO rectangular border!) -->
            <button
              type="button"
              class="blended-art-header"
              onclick={() => {
                playPaperTurnSound();
                artPickerOpen = !artPickerOpen;
              }}
              aria-label={`${activeArt.name} illustration — click to change`}
            >
              <img src={activeArt.ditherUrl} alt={activeArt.name} class="blended-art-img" />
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
                  placeholder="Write what happened today… Paste (Ctrl+V) or drop any photo right onto the page."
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

          <!-- RIGHT PAGE: HOW IT WENT (1-Click Everyday Moods + Reflection + Effortless Photo Memories) -->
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

            <!-- 1-Click Everyday Mood Bar (Normal Human Moods x Edo Animal Woodblock Emblems!) -->
            <div class="everyday-mood-bar" role="radiogroup" aria-label="How did today go?">
              {#each EVERYDAY_MOODS as mood (mood.id)}
                <button
                  type="button"
                  role="radio"
                  aria-checked={activeMood.id === mood.id}
                  class={['mood-pill', activeMood.id === mood.id && 'selected']}
                  onclick={() => selectEverydayMood(mood)}
                  title={`${mood.label} — ${mood.hint}`}
                >
                  <img src={EDO_ARTWORKS[mood.artId].badgeUrl} alt="" class="mood-animal-img" />
                  <span>{mood.shortLabel}</span>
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
                <button
                  type="button"
                  class="q-tool"
                  onclick={() => {
                    photoTargetSide = 'left_day';
                    photoInputEl?.click();
                  }}
                  title="Add a photo memory (or press Ctrl+V / drag onto page)"
                >
                  ＋ Photo
                </button>
                <button
                  type="button"
                  class={['q-tool', notePopoverOpen && 'active']}
                  onclick={() => {
                    notePopoverOpen = !notePopoverOpen;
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
              </div>

              <div class="foot-nav-right">
                <span class="leaf-count">{currentIndex + 1} / {spreads.length}</span>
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

        <!-- Snappy 2.5D Turning Page Shadow Leaf Overlay -->
        {#if flippingDir}
          <div class={['turn-leaf-anim', flippingDir]} aria-hidden="true"></div>
        {/if}
      </div>
    </div>

    <!-- Clean Compact Popovers (Zero Giant Workshop Modal!) -->
    {#if artPickerOpen}
      <div class="mini-scrim" role="presentation" onclick={(e) => e.target === e.currentTarget && (artPickerOpen = false)}>
        <div class="mini-popover art-pop" role="dialog" aria-label="Choose Edo Page Artwork">
          <div class="mp-head">
            <strong>Choose Edo Artwork for This Entry</strong>
            <button type="button" onclick={() => (artPickerOpen = false)} aria-label="Close Artwork Picker">×</button>
          </div>
          <div class="mp-art-grid">
            {#each EDO_ARTWORK_LIST as art (art.id)}
              <button
                type="button"
                class={['mp-art-btn', activeArt.id === art.id && 'selected']}
                onclick={() => chooseEntryArtwork(art.id)}
              >
                <img src={art.badgeUrl} alt="" />
                <span>{art.name}</span>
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
                <span class="paper-dot" style="background: {item.paperBase}; border-color: {item.vermilion};">{item.kanji}</span>
                <span>{item.name}</span>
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
                  void onBurnEntry(currentEntry.id, burnHardWipe);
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

    <RibbonIndexPopup
      open={indexOpen}
      {spreads}
      {currentIndex}
      onClose={() => (indexOpen = false)}
      {onSelectIndex}
      {onNewSpread}
      {onSearch}
    />
  </div>
{/if}

<style>
  .hidden-file-input { display: none; }

  .semi3d-spread-stage {
    position: relative;
    width: 100%;
    height: 100%;
    padding: 16px 22px 20px;
    display: grid;
    place-items: center;
    perspective: 1800px;
  }

  .semi3d-open-book {
    position: relative;
    width: min(1110px, 95vw);
    height: min(726px, 93vh);
    display: flex;
    align-items: stretch;
    background: var(--board-col);
    padding: 7px 14px 10px;
    border-radius: 6px;
    border: 1.5px solid #24170f;
    box-shadow: 0 24px 56px rgba(18, 11, 5, 0.42);
  }

  .spread-contact-shadow {
    position: absolute;
    inset: 14px -8px -18px;
    background: radial-gradient(ellipse at 50% 60%, rgba(18, 11, 5, 0.34), transparent 76%);
    pointer-events: none;
    z-index: -1;
  }

  /* Subtle Aged Antique Bronze Cover Corners */
  .board-corner {
    position: absolute;
    width: 24px;
    height: 24px;
    background: linear-gradient(135deg, #b59254, #7d6031);
    border: 1px solid rgba(38, 26, 12, 0.52);
    z-index: 1;
    pointer-events: none;
  }

  .board-corner.tl { top: -1px; left: -1px; border-radius: 5px 0 8px 0; }
  .board-corner.tr { top: -1px; right: -1px; border-radius: 0 5px 0 8px; }
  .board-corner.bl { bottom: -1px; left: -1px; border-radius: 0 8px 0 5px; }
  .board-corner.br { bottom: -1px; right: -1px; border-radius: 8px 0 5px 0; }

  /* 2.5D Stepped Multi-Leaf Deckle Paper Stacks on Left & Right Edges */
  .leaf-stack {
    width: 11px;
    background: repeating-linear-gradient(
      90deg,
      var(--page-stack) 0px,
      var(--page-stack) 2px,
      rgba(58, 42, 24, 0.2) 3px
    );
    border-top: 1px solid rgba(58, 42, 24, 0.4);
    border-bottom: 1px solid rgba(58, 42, 24, 0.45);
    z-index: 2;
  }

  .leaf-stack.left { border-left: 1px solid rgba(46, 32, 18, 0.45); border-radius: 3px 0 0 3px; }
  .leaf-stack.right { border-right: 1px solid rgba(46, 32, 18, 0.45); border-radius: 0 3px 3px 0; }

  /* Main Supple Arched-Light Washi Paper Spread */
  .paper-spread {
    position: relative;
    flex: 1;
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    background-color: var(--paper-base);
    background-image:
      linear-gradient(90deg, rgba(46, 32, 18, 0.08) 0%, transparent 4%, transparent 46%, rgba(36, 24, 12, 0.14) 50%, transparent 54%, transparent 96%, rgba(46, 32, 18, 0.08) 100%),
      linear-gradient(0deg, var(--paper-tint), var(--paper-tint)),
      url('/assets/materials/soft_washi_albedo.jpg');
    background-size: 100% 100%, 100% 100%, cover;
    color: var(--ink-primary);
    border-radius: 2px;
    box-shadow: inset 0 0 24px rgba(56, 38, 20, 0.14);
    overflow: hidden;
    z-index: 3;
  }

  /* Quiet Top Margin Bar */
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
    background: #a33024;
    color: #f8eedb;
    border: none;
    border-radius: 0 0 4px 4px;
    padding: 3px 12px 5px;
    margin-top: -10px;
    display: flex;
    align-items: center;
    gap: 6px;
    font-family: var(--font-brush);
    font-size: 0.78rem;
    cursor: pointer;
    box-shadow: 0 4px 10px rgba(24, 10, 6, 0.26);
    transition: transform 0.14s ease;
  }

  .ribbon-bookmark small { font-family: var(--font-serif); font-size: 0.62rem; }
  .ribbon-bookmark:hover { transform: translateY(2px); }

  .save-badge { font-family: var(--font-mono); font-size: 0.56rem; color: var(--ink-mist); margin-right: 3px; }

  .mini-ctrl {
    width: 21px;
    height: 21px;
    border: 1px solid rgba(56, 40, 26, 0.22);
    border-radius: 3px;
    background: rgba(255, 250, 240, 0.52);
    color: var(--ink-muted);
    font-size: 0.68rem;
    display: grid;
    place-items: center;
    cursor: pointer;
  }

  .mini-ctrl.drag { cursor: grab; }
  .mini-ctrl.close:hover { background: var(--vermilion); color: #fff; border-color: var(--vermilion); }

  /* Double Page Grid */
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

  .folio-page.drop-highlight { outline: 2px dashed var(--vermilion); outline-offset: -4px; border-radius: 4px; }

  .spine-gutter {
    background: linear-gradient(
      90deg,
      rgba(44, 30, 18, 0) 0%,
      rgba(36, 22, 12, 0.16) 45%,
      rgba(22, 13, 6, 0.28) 50%,
      rgba(36, 22, 12, 0.14) 55%,
      rgba(44, 30, 18, 0) 100%
    );
  }

  .folio-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .date-tag { display: flex; align-items: center; gap: 8px; }

  .date-kanji {
    width: 26px;
    height: 26px;
    border: 1.4px solid var(--ink-primary);
    border-radius: 3px;
    display: grid;
    place-items: center;
    font-family: var(--font-brush);
    font-size: 0.96rem;
  }

  .date-kanji.truth { border-color: var(--vermilion); color: var(--vermilion); }
  .date-tag time, .date-tag strong { display: block; font-family: var(--font-brush); font-size: 1rem; font-weight: 400; }
  .date-tag small { display: block; font-family: var(--font-mono); font-size: 0.56rem; letter-spacing: 0.1em; color: var(--ink-muted); }

  .art-swap-chip {
    background: transparent;
    border: 1px dashed rgba(56, 40, 26, 0.28);
    border-radius: 4px;
    padding: 3px 8px;
    font-family: var(--font-brush);
    font-size: 0.7rem;
    color: var(--ink-muted);
    cursor: pointer;
  }

  .art-swap-chip:hover { border-color: var(--vermilion); color: var(--vermilion); }

  /* Blended Transparent Okami x Eastward Header Illustration (ZERO box, ZERO border!) */
  .blended-art-header {
    appearance: none;
    background: transparent;
    border: none;
    padding: 0;
    height: 158px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    overflow: hidden;
    transition: transform 0.18s ease;
  }

  .blended-art-header:hover { transform: scale(1.015); }

  .blended-art-img {
    max-width: 100%;
    max-height: 154px;
    object-fit: contain;
    image-rendering: pixelated;
  }

  .entry-title-in {
    flex: 0 0 auto;
    width: 100%;
    border: none;
    border-bottom: 1px dashed rgba(56, 40, 26, 0.24);
    padding: 2px 0 4px;
    background: transparent;
    color: var(--ink-primary);
    font-family: var(--font-brush);
    font-size: 1.32rem;
    outline: none;
    user-select: text;
  }

  /* 1-Click Everyday Mood Bar (Normal Human Moods x Edo Animal Emblems!) */
  .everyday-mood-bar {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 4px;
    padding: 2px 0 6px;
    border-bottom: 1px dashed rgba(56, 40, 26, 0.2);
  }

  .mood-pill {
    background: transparent;
    border: 1px solid transparent;
    border-radius: 5px;
    padding: 4px 2px 5px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    cursor: pointer;
    color: var(--ink-muted);
    transition: background 0.14s ease, border-color 0.14s ease, transform 0.14s ease;
  }

  .mood-pill:hover {
    background: rgba(56, 40, 26, 0.06);
    transform: translateY(-2px);
  }

  .mood-pill.selected {
    background: rgba(166, 51, 38, 0.1);
    border-color: rgba(166, 51, 38, 0.56);
    color: var(--vermilion);
    font-weight: 700;
  }

  .mood-animal-img {
    width: 40px;
    height: 40px;
    object-fit: contain;
    image-rendering: pixelated;
  }

  .mood-pill span {
    font-family: var(--font-serif);
    font-size: 0.6rem;
    white-space: nowrap;
  }

  /* Quick Context Chips */
  .context-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .ctx-chip {
    background: transparent;
    border: 1px solid rgba(56, 40, 26, 0.2);
    border-radius: 12px;
    padding: 2px 8px;
    font-family: var(--font-mono);
    font-size: 0.58rem;
    color: var(--ink-muted);
    cursor: pointer;
  }

  .ctx-chip.on {
    background: #2b1f16;
    border-color: #2b1f16;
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
    border-left: 3px solid var(--vermilion);
    border-radius: 0 3px 3px 0;
    font-size: 0.78rem;
  }

  .washi-note.ochre { background: rgba(235, 215, 173, 0.62); }
  .washi-note.blush { background: rgba(232, 199, 190, 0.62); }
  .washi-note.sage { background: rgba(210, 220, 196, 0.62); }
  .washi-note.indigo { background: rgba(202, 212, 222, 0.62); }
  .washi-note p { margin: 0; }
  .note-rm { position: absolute; top: 3px; right: 5px; background: none; border: none; color: var(--ink-muted); cursor: pointer; }

  .secret-crease { border: 1px dashed rgba(166, 51, 38, 0.44); background: rgba(166, 51, 38, 0.05); border-radius: 4px; padding: 6px 9px; }
  .crease-toggle { background: none; border: none; padding: 0; color: var(--vermilion); font-family: var(--font-brush); font-size: 0.76rem; cursor: pointer; }
  .crease-textarea { width: 100%; margin-top: 4px; border: none; background: transparent; color: var(--ink-primary); font-family: var(--font-serif); font-style: italic; font-size: 0.8rem; resize: none; outline: none; user-select: text; }

  .folio-bottom {
    margin-top: auto;
    padding-top: 5px;
    border-top: 1px solid var(--paper-rule);
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }

  .quiet-tools { display: flex; align-items: center; gap: 5px; }
  .foot-nav-right { display: flex; align-items: center; gap: 10px; }
  .leaf-count, .leaf-num { font-family: var(--font-brush); font-size: 0.74rem; color: var(--ink-muted); }

  .q-tool {
    background: rgba(255, 251, 242, 0.62);
    border: 1px solid rgba(56, 40, 26, 0.26);
    border-radius: 4px;
    padding: 3px 9px;
    font-family: var(--font-brush);
    font-size: 0.74rem;
    color: var(--ink-primary);
    cursor: pointer;
  }

  .q-tool:hover, .q-tool.active { background: #2b1f16; color: #f6ebd6; border-color: #2b1f16; }
  .q-tool.danger { border-color: #a63326; color: #a63326; }
  .q-tool.danger:hover { background: #a63326; color: #fff; }

  .turn-btn { background: none; border: none; color: var(--ink-primary); font-family: var(--font-brush); font-size: 0.82rem; cursor: pointer; }
  .turn-btn:disabled { opacity: 0.32; cursor: default; }

  .sealed-state { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; color: var(--ink-muted); text-align: center; }
  .sealed-state span { font-family: var(--font-brush); font-size: 2.2rem; color: var(--vermilion); }

  /* Snappy 2.5D Page-Turn Leaf Sweep (Zero Three.js lag!) */
  .turn-leaf-anim {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 50%;
    background-color: var(--paper-base);
    background-image: linear-gradient(90deg, rgba(24, 15, 8, 0.16), transparent 22%, rgba(24, 15, 8, 0.08));
    pointer-events: none;
    z-index: 10;
    box-shadow: 0 0 28px rgba(18, 11, 5, 0.28);
  }

  .turn-leaf-anim.next {
    right: 0;
    transform-origin: left center;
    animation: turnNext 0.28s cubic-bezier(0.32, 0.04, 0.22, 1) forwards;
  }

  .turn-leaf-anim.prev {
    left: 0;
    transform-origin: right center;
    animation: turnPrev 0.28s cubic-bezier(0.32, 0.04, 0.22, 1) forwards;
  }

  @keyframes turnNext {
    from { transform: rotateY(0deg); opacity: 0.96; }
    to { transform: rotateY(-172deg); opacity: 0.2; }
  }

  @keyframes turnPrev {
    from { transform: rotateY(0deg); opacity: 0.96; }
    to { transform: rotateY(172deg); opacity: 0.2; }
  }

  /* Compact Popovers */
  .mini-scrim {
    position: fixed;
    inset: 0;
    z-index: 40;
    background: rgba(18, 12, 8, 0.22);
    display: grid;
    place-items: center;
    padding: 20px;
  }

  .mini-popover {
    width: min(440px, 90vw);
    background-color: #f4ecdc;
    background-image: url('/assets/materials/soft_washi_albedo.jpg');
    background-size: cover;
    border: 1.4px solid #473322;
    border-radius: 6px;
    padding: 14px 16px;
    box-shadow: 0 22px 54px rgba(14, 9, 5, 0.38);
    display: flex;
    flex-direction: column;
    gap: 10px;
    color: #211913;
  }

  .mini-popover.art-pop { width: min(520px, 92vw); }
  .mp-head { display: flex; justify-content: space-between; align-items: center; }
  .mp-head strong { font-family: var(--font-brush); font-size: 1rem; font-weight: 400; }
  .mp-head button { width: 24px; height: 24px; background: none; border: 1px solid rgba(56, 40, 26, 0.3); border-radius: 3px; cursor: pointer; }
  .mp-kicker { font-family: var(--font-mono); font-size: 0.58rem; letter-spacing: 0.14em; color: #6c5742; }

  .mp-art-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 7px; }
  .mp-art-btn {
    background: rgba(255, 251, 242, 0.72);
    border: 1px solid rgba(56, 40, 26, 0.22);
    border-radius: 4px;
    padding: 6px 4px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    cursor: pointer;
    color: #211913;
  }
  .mp-art-btn img { width: 48px; height: 48px; object-fit: contain; image-rendering: pixelated; }
  .mp-art-btn span { font-size: 0.62rem; text-align: center; }
  .mp-art-btn.selected { border-color: #a63326; background: rgba(166, 51, 38, 0.1); }

  .mp-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .swatch-group, .side-group { display: flex; gap: 5px; }
  .sw { padding: 3px 8px; border: 1px solid rgba(56, 40, 26, 0.3); border-radius: 3px; font-size: 0.7rem; text-transform: capitalize; cursor: pointer; }
  .sw.ochre { background: #ebd7ad; }
  .sw.blush { background: #e8c7be; }
  .sw.sage { background: #d2dcc4; }
  .sw.indigo { background: #cad4de; }
  .sw.on { outline: 2px solid #a63326; }

  .mini-popover textarea {
    width: 100%;
    background: rgba(255, 252, 244, 0.88);
    border: 1px solid rgba(56, 40, 26, 0.3);
    border-radius: 4px;
    padding: 7px 9px;
    font-family: var(--font-serif);
    font-size: 0.82rem;
    color: #211913;
    resize: none;
    user-select: text;
  }

  .mp-submit {
    align-self: flex-end;
    background: #2b1f16;
    color: #f6ebd6;
    border: none;
    border-radius: 4px;
    padding: 6px 14px;
    font-family: var(--font-brush);
    font-size: 0.8rem;
    cursor: pointer;
  }

  .paper-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
  .paper-opt {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    background: rgba(255, 251, 242, 0.7);
    border: 1px solid rgba(56, 40, 26, 0.24);
    border-radius: 4px;
    cursor: pointer;
    color: #211913;
    font-family: var(--font-serif);
    font-size: 0.74rem;
    text-align: left;
  }
  .paper-opt.selected { border-color: #a63326; background: rgba(166, 51, 38, 0.08); }
  .paper-dot { width: 34px; height: 26px; border: 1.2px solid; border-radius: 3px; display: grid; place-items: center; font-family: var(--font-brush); font-size: 0.7rem; flex-shrink: 0; }

  .ritual-actions { display: flex; flex-direction: column; gap: 8px; }
  .capsule-row, .burn-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 0.74rem; }
  .burn-row label { display: flex; align-items: center; gap: 5px; accent-color: #a63326; }

  .lightbox-card {
    max-width: 82vw;
    max-height: 82vh;
    background: #faf5e8;
    border: 1.5px solid #3c2918;
    border-radius: 6px;
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    box-shadow: 0 26px 64px rgba(10, 6, 3, 0.55);
  }

  .lightbox-card img { max-width: 76vw; max-height: 68vh; object-fit: contain; border-radius: 2px; }
  .lb-bar { display: flex; justify-content: space-between; align-items: center; font-family: var(--font-brush); font-size: 0.88rem; color: #211913; }
  .lb-bar button { background: #2b1f16; color: #f6ebd6; border: none; border-radius: 4px; padding: 4px 12px; font-family: var(--font-brush); cursor: pointer; }
</style>
