<script lang="ts">
  import { onDestroy } from 'svelte';
  import {
    convertPhotoToAscii,
    type AddAttachmentRequest,
    type Attachment,
    type Book,
    type BookTheme,
    type SearchHit,
    type SpreadBundle,
    type SpreadEntry,
    type SpreadSide,
    type SumiSceneKind,
  } from '../lib/bridge';
  import { playPaperTurnSound } from '../lib/edoAudio';
  import type { AsciiRenderMode } from '../lib/gpuAsciiEngine';
  import {
    BOOK_THEMES,
    COVER_FABRICS,
    SCENE_CATALOG,
    themeCssVars,
  } from '../lib/themes';
  import HankoSeal from './HankoSeal.svelte';
  import PageCurlCanvas from './PageCurlCanvas.svelte';
  import SumiAsciiCanvas from './SumiAsciiCanvas.svelte';
  import SuzuribakoWorkbench from './SuzuribakoWorkbench.svelte';

  type BookTab = 'spread' | 'index' | 'search' | 'theme';

  interface Props {
    book: Book;
    spreads: SpreadBundle[];
    currentIndex: number;
    asciiMode: AsciiRenderMode;
    saveStatus: 'saved' | 'saving' | 'dirty';
    onChangeAsciiMode: (mode: AsciiRenderMode) => void;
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

  let activeTab = $state<BookTab>('spread');
  let sceneOverride = $state<SumiSceneKind | null>(null);
  let searchQuery = $state('');
  let searchHits = $state<SearchHit[]>([]);
  let searching = $state(false);
  let flapOpen = $state(false);
  let dragOverSide = $state<SpreadSide | null>(null);

  // 60fps curved page-curl physics state
  let spreadEl: HTMLDivElement | undefined = $state();
  let curlDirection = $state<'next' | 'prev' | null>(null);
  let curlProgress = $state(0);
  let draggingCurl = false;
  let animRaf = 0;

  const palette = $derived(BOOK_THEMES[book.theme]);
  const fabric = $derived(COVER_FABRICS[book.cover_fabric]);

  const currentBundle = $derived(spreads[currentIndex] ?? null);
  const currentEntry = $derived(currentBundle?.entry ?? null);
  const currentAttachments = $derived<Attachment[]>(currentBundle?.attachments ?? []);
  const leftAttachments = $derived(currentAttachments.filter((a) => a.side === 'left_day'));
  const rightAttachments = $derived(currentAttachments.filter((a) => a.side === 'right_truth'));

  const activeScene = $derived<SumiSceneKind>(
    sceneOverride ?? currentBundle?.emotion_summary.scene ?? 'mist_mountains',
  );
  const sceneMeta = $derived(SCENE_CATALOG[activeScene]);
  const sceneIntensity = $derived(currentBundle?.emotion_summary.scene_intensity ?? 0.72);

  const canGoPrev = $derived(currentIndex > 0);
  const canGoNext = $derived(currentIndex < spreads.length - 1);

  const isCapsuleLocked = $derived(
    Boolean(
      currentEntry?.time_capsule_unlock_at &&
        new Date(currentEntry.time_capsule_unlock_at).getTime() > Date.now(),
    ),
  );

  const themeList = Object.values(BOOK_THEMES);
  const sceneList = Object.values(SCENE_CATALOG);

  function stopCurlAnimation() {
    if (animRaf) {
      cancelAnimationFrame(animRaf);
      animRaf = 0;
    }
  }

  function animateCurl(
    dir: 'next' | 'prev',
    fromProgress: number,
    toProgress: number,
    commitOnEnd: boolean,
  ) {
    stopCurlAnimation();
    curlDirection = dir;
    if (commitOnEnd) playPaperTurnSound();
    const durationMs = Math.max(200, Math.abs(toProgress - fromProgress) * 460);
    let startMs: number | null = null;
    let swapped = false;

    const tick = (now: number) => {
      if (startMs === null) startMs = now;
      const u = Math.min(1, Math.max(0, (now - startMs) / durationMs));
      const eased = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      curlProgress = fromProgress + (toProgress - fromProgress) * eased;

      if (commitOnEnd && !swapped && curlProgress >= 0.52) {
        swapped = true;
        const target = dir === 'next' ? currentIndex + 1 : currentIndex - 1;
        onSelectIndex(target);
        sceneOverride = null;
        flapOpen = false;
      }

      if (u < 1) {
        animRaf = requestAnimationFrame(tick);
      } else {
        if (commitOnEnd && !swapped) {
          const target = dir === 'next' ? currentIndex + 1 : currentIndex - 1;
          onSelectIndex(target);
          sceneOverride = null;
          flapOpen = false;
        }
        curlProgress = 0;
        curlDirection = null;
        animRaf = 0;
      }
    };

    animRaf = requestAnimationFrame(tick);
  }

  function triggerFlip(direction: 'next' | 'prev') {
    if (draggingCurl || animRaf) return;
    if (direction === 'next' && !canGoNext) return;
    if (direction === 'prev' && !canGoPrev) return;
    animateCurl(direction, 0.02, 1.0, true);
  }

  function startEdgeDrag(direction: 'next' | 'prev', event: PointerEvent) {
    if (direction === 'next' && !canGoNext) return;
    if (direction === 'prev' && !canGoPrev) return;
    stopCurlAnimation();
    draggingCurl = true;
    curlDirection = direction;
    curlProgress = 0.08;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  function moveEdgeDrag(event: PointerEvent) {
    if (!draggingCurl || !spreadEl || !curlDirection) return;
    const rect = spreadEl.getBoundingClientRect();
    const relX = Math.max(0, Math.min(1, (event.clientX - rect.left) / Math.max(1, rect.width)));
    curlProgress = curlDirection === 'next' ? Math.max(0.04, 1 - relX) : Math.max(0.04, relX);
  }

  function endEdgeDrag() {
    if (!draggingCurl || !curlDirection) return;
    const dir = curlDirection;
    const p = curlProgress;
    draggingCurl = false;
    if (p > 0.34) {
      animateCurl(dir, p, 1.0, true);
    } else {
      animateCurl(dir, p, 0.0, false);
    }
  }

  function patchCurrent(patch: Partial<SpreadEntry>) {
    if (!currentEntry) return;
    onUpdateEntry({ ...currentEntry, ...patch });
  }

  function updateContinuationPage(pageIdx: number, body: string) {
    if (!currentEntry) return;
    const nextPages = currentEntry.extra_pages.map((p, idx) =>
      idx === pageIdx ? { ...p, body } : p,
    );
    patchCurrent({ extra_pages: nextPages });
  }

  async function handleFileDrop(side: SpreadSide, event: DragEvent) {
    event.preventDefault();
    dragOverSide = null;
    if (!currentEntry) return;
    const file = event.dataTransfer?.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const rendered = await convertPhotoToAscii(bytes, {
      width: 48,
      style: 'braille_ultra',
      contrast: 1.2,
      brightness: 0,
      edge_boost: 0.3,
      invert: false,
      char_aspect: 1.9,
    });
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
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (event.key === 'ArrowRight') {
      triggerFlip('next');
    } else if (event.key === 'ArrowLeft') {
      triggerFlip('prev');
    }
  }

  function formatEmotionLabel(kind: string, custom: string | null): string {
    if (custom) return custom;
    return kind
      .split('_')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }

  function toKanjiNumber(num: number): string {
    const digits = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
    return digits[num] ?? String(num);
  }

  onDestroy(() => {
    stopCurlAnimation();
  });
</script>

<svelte:window onkeydown={handleKeydown} />

{#snippet stitchedSpineGutter()}
  <div class="stitched-spine-gutter" aria-hidden="true">
    <svg class="inner-thread-svg" viewBox="0 0 46 660" preserveAspectRatio="none">
      <defs>
        <linearGradient id="innerSilk" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#faf0d8" />
          <stop offset="50%" stop-color={fabric.stitch} />
          <stop offset="100%" stop-color="#6b4f27" />
        </linearGradient>
        <radialGradient id="holeShadow">
          <stop offset="0%" stop-color="rgba(14,8,4,0.92)" />
          <stop offset="100%" stop-color="rgba(14,8,4,0)" />
        </radialGradient>
      </defs>
      <line x1="23" y1="0" x2="23" y2="660" stroke="rgba(26,16,8,0.45)" stroke-width="2" />
      {#each [120, 258, 396, 534] as y (y)}
        <circle cx="8" cy={y} r="6.5" fill="url(#holeShadow)" />
        <circle cx="38" cy={y} r="6.5" fill="url(#holeShadow)" />
        <circle cx="8" cy={y} r="2.6" fill="#18100a" />
        <circle cx="38" cy={y} r="2.6" fill="#18100a" />
        <path
          d={`M 8 ${y} Q 23 ${y - 4} 38 ${y}`}
          fill="none"
          stroke="url(#innerSilk)"
          stroke-width="3.6"
          stroke-linecap="round"
        />
        <path
          d={`M 8 ${y} Q 23 ${y - 4} 38 ${y}`}
          fill="none"
          stroke="rgba(255,252,240,0.45)"
          stroke-width="0.9"
          stroke-dasharray="3 3"
        />
      {/each}
    </svg>
    <span class="hanshin-title">{book.title}</span>
    <span class="hanshin-num">{currentIndex + 1}/{spreads.length}</span>
  </div>
{/snippet}

<div
  class="sanctuary-desk"
  style="
    {themeCssVars(palette)};
    --cloth-url: url('{fabric.textureUrl}');
    --cloth-tint: {fabric.tintOverlay};
    --cover-base: {fabric.base};
    --cover-stitch: {fabric.stitch};
  "
>
  <!-- Whisper-quiet cedar desk margin info (no square desktop chrome!) -->
  <div class="desk-top-whisper">
    <button type="button" class="whisper-link" onclick={onCloseCover}>
      ← Fold Volume Closed
    </button>
    <span class="whisper-status">
      {book.title} · {saveStatus === 'saving' ? 'Inking...' : saveStatus === 'dirty' ? 'Wet ink' : 'Saved locally'}
    </span>
  </div>

  <!-- Physical Cloth-Bound Open Edo Book resting on the Cedar Table -->
  <div class="open-wahon-book">
    <div class="book-body-row">
      <!-- Hanging Crimson Silk Shiori Ribbon Bookmark -->
      {#if currentEntry}
        <button
          type="button"
          class={['shiori-ribbon', currentEntry.is_bookmarked && 'pinned']}
          onclick={() => onToggleBookmark(currentEntry.id, !currentEntry.is_bookmarked)}
          title={currentEntry.is_bookmarked ? 'Remove silk ribbon' : 'Pin crimson silk ribbon'}
          aria-label="Toggle ribbon bookmark"
        >
          <span>{currentEntry.is_bookmarked ? '栞' : '·'}</span>
        </button>
      {/if}

      <!-- Left Folded Fukurotoji Multi-Leaf Stack -->
      <div class="fukurotoji-stack left" aria-hidden="true"></div>

      <!-- Sculpted Open Two-Page Washi Spread -->
      <div class="curved-spread" bind:this={spreadEl}>
        {#if activeTab === 'spread' && currentEntry}
          <!-- LEFT PAGE: 昼 THE DAY ("What Happened") -->
          <section
            class={['washi-leaf left-leaf', dragOverSide === 'left_day' && 'drop-highlight']}
            aria-label="Left Page: The Day"
            ondragover={(e) => {
              e.preventDefault();
              dragOverSide = 'left_day';
            }}
            ondragleave={() => (dragOverSide = null)}
            ondrop={(e) => void handleFileDrop('left_day', e)}
          >
            <div class="washi-paper-bg" aria-hidden="true"></div>
            <div class="kyokaku-page">
              <header class="page-head">
                <div class="head-date">
                  <span class="kanji-side-mark">昼</span>
                  <div>
                    <time>{currentEntry.entry_date}</time>
                    <span class="folio-sub">What Happened</span>
                  </div>
                </div>
                <HankoSeal
                  glyph={currentEntry.hanko_stamp?.glyph ?? book.seal_inscription}
                  size={42}
                  title={currentEntry.hanko_stamp?.caption ?? 'Entry Seal'}
                />
              </header>

              {#if currentEntry.burned_at}
                <div class="ash-memorial">
                  <span>火 · Released to Ash on {currentEntry.burned_at.slice(0, 10)}</span>
                  <p>This spread was let go in the Impermanence ritual. Silence remains.</p>
                </div>
              {:else if isCapsuleLocked}
                <div class="capsule-sealed">
                  <HankoSeal glyph="封" size={54} title="Time Capsule Seal" filled={true} />
                  <strong>Time Capsule Sealed</strong>
                  <p>Unlocks on {currentEntry.time_capsule_unlock_at?.slice(0, 10)}.</p>
                </div>
              {:else}
                <!-- Museum-Grade Living Sumi-e ASCII Artwork Printed Directly onto Aged Washi -->
                <div class="sumi-art-window">
                  <SumiAsciiCanvas
                    scene={activeScene}
                    theme={book.theme}
                    mode={asciiMode}
                    intensity={sceneIntensity}
                    densityScale={1.04}
                    ariaLabel={`Sumi-e ${sceneMeta.name} ASCII scene`}
                  />
                  <span class="art-colophon">{sceneMeta.kanji} · {sceneMeta.name}</span>
                </div>

                <input
                  type="text"
                  class="ink-title-input"
                  value={currentEntry.title}
                  placeholder="Title this day..."
                  aria-label="Spread title"
                  oninput={(e) => patchCurrent({ title: e.currentTarget.value })}
                />

                <div class="scrollable-ink-area">
                  <textarea
                    class="washi-writing"
                    value={currentEntry.day_narrative}
                    placeholder="Write what happened today — drop a photo anywhere on this page to etch it in ASCII..."
                    aria-label="What happened today"
                    oninput={(e) => patchCurrent({ day_narrative: e.currentTarget.value })}
                  ></textarea>

                  <!-- Placed Artifacts on Left Page (Polaroids, Fusen Notes, Voice Waveforms, Doodles) -->
                  {#if leftAttachments.length > 0}
                    <div class="placed-artifacts">
                      {#each leftAttachments as att (att.id)}
                        {#if att.kind === 'photo_ascii_polaroid'}
                          <figure class="washi-polaroid">
                            <button type="button" class="rm-att" onclick={() => void onDeleteAttachment(att.id)} title="Remove">×</button>
                            <pre>{att.ascii_payload}</pre>
                            <figcaption>{att.title}</figcaption>
                          </figure>
                        {:else if att.kind === 'margin_note'}
                          <aside class={['fusen-slip', att.title || 'ochre']}>
                            <button type="button" class="rm-att" onclick={() => void onDeleteAttachment(att.id)} title="Peel off">×</button>
                            <p>{att.ascii_payload}</p>
                          </aside>
                        {:else if att.kind === 'voice_memo'}
                          <div class="voice-strip">
                            <span>♪ {att.title}</span>
                            <code>{att.ascii_payload}</code>
                            <small>{((att.duration_ms ?? 0) / 1000).toFixed(1)}s</small>
                            <button type="button" class="rm-att inline" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                          </div>
                        {:else if att.kind === 'ink_doodle' && att.blob_ref}
                          <figure class="ink-sketch-card">
                            <button type="button" class="rm-att" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                            <img src={att.blob_ref} alt={att.title} />
                            <figcaption>{att.title}</figcaption>
                          </figure>
                        {/if}
                      {/each}
                    </div>
                  {/if}

                  <!-- Continuation Spillover Leaves -->
                  {#each currentEntry.extra_pages as extra, idx (extra.page_number)}
                    <div class="continuation-leaf">
                      <span class="cont-label">Continuation Leaf #{extra.page_number}</span>
                      <textarea
                        class="washi-writing compact"
                        value={extra.body}
                        placeholder="Continue writing on this stitched overflow leaf..."
                        oninput={(e) => updateContinuationPage(idx, e.currentTarget.value)}
                      ></textarea>
                    </div>
                  {/each}
                </div>
              {/if}

              <footer class="leaf-foot">
                <button
                  type="button"
                  class="turn-link"
                  disabled={!canGoPrev}
                  onclick={() => triggerFlip('prev')}
                  aria-label="Flip to previous spread"
                >
                  ← Previous Folio
                </button>
                <span class="kanji-folio">第{toKanjiNumber(currentIndex + 1)}葉</span>
              </footer>
            </div>

            {#if canGoPrev}
              <div
                class="drag-peel-margin left"
                role="presentation"
                onpointerdown={(e) => startEdgeDrag('prev', e)}
                onpointermove={moveEdgeDrag}
                onpointerup={endEdgeDrag}
                onpointercancel={endEdgeDrag}
                title="Drag right to turn back"
              ></div>
            {/if}
          </section>

          <!-- CENTER STITCHED BINDING SPINE (Visible Twisted Silk Thread Loops Holding the Folded Pages!) -->
          {@render stitchedSpineGutter()}

          <!-- RIGHT PAGE: 心 THE TRUTH ("How It Actually Felt") -->
          <section
            class={['washi-leaf right-leaf', dragOverSide === 'right_truth' && 'drop-highlight']}
            aria-label="Right Page: The Truth"
            ondragover={(e) => {
              e.preventDefault();
              dragOverSide = 'right_truth';
            }}
            ondragleave={() => (dragOverSide = null)}
            ondrop={(e) => void handleFileDrop('right_truth', e)}
          >
            <div class="washi-paper-bg" aria-hidden="true"></div>
            <div class="kyokaku-page">
              <header class="page-head">
                <div class="head-date">
                  <span class="kanji-side-mark truth">心</span>
                  <div>
                    <strong class="truth-heading">How It Actually Felt</strong>
                    <span class="folio-sub">
                      Energy {currentEntry.energy_level ?? '—'} · Calm {currentEntry.calm_level ?? '—'}
                    </span>
                  </div>
                </div>
              </header>

              {#if currentEntry.burned_at}
                <div class="ash-memorial">
                  <span>静 · Stillness After Letting Go</span>
                </div>
              {:else if isCapsuleLocked}
                <div class="capsule-sealed">
                  <p>The honest reflection beneath this seal awaits its day.</p>
                </div>
              {:else}
                <!-- Quiet Ink-Brush Emotion Marks -->
                {#if currentEntry.emotions.length > 0}
                  <div class="emotion-marks" aria-label="Blended emotions">
                    {#each currentEntry.emotions as emo (`${emo.kind}-${emo.label ?? ''}`)}
                      <div class="emo-mark">
                        <div class="emo-top">
                          <span>{formatEmotionLabel(emo.kind, emo.label)}</span>
                          <small>{emo.intensity}%</small>
                        </div>
                        <span class="emo-brush"><i style="width: {emo.intensity}%;"></i></span>
                      </div>
                    {/each}
                  </div>
                {/if}

                <div class="scrollable-ink-area">
                  <textarea
                    class="washi-writing truth-writing"
                    value={currentEntry.truth_narrative}
                    placeholder="Write how today *actually* felt beneath the surface..."
                    aria-label="How it actually felt"
                    oninput={(e) => patchCurrent({ truth_narrative: e.currentTarget.value })}
                  ></textarea>

                  <!-- Placed Artifacts on Right Page -->
                  {#if rightAttachments.length > 0}
                    <div class="placed-artifacts">
                      {#each rightAttachments as att (att.id)}
                        {#if att.kind === 'photo_ascii_polaroid'}
                          <figure class="washi-polaroid">
                            <button type="button" class="rm-att" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                            <pre>{att.ascii_payload}</pre>
                            <figcaption>{att.title}</figcaption>
                          </figure>
                        {:else if att.kind === 'margin_note'}
                          <aside class={['fusen-slip', att.title || 'ochre']}>
                            <button type="button" class="rm-att" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                            <p>{att.ascii_payload}</p>
                          </aside>
                        {:else if att.kind === 'voice_memo'}
                          <div class="voice-strip">
                            <span>♪ {att.title}</span>
                            <code>{att.ascii_payload}</code>
                            <small>{((att.duration_ms ?? 0) / 1000).toFixed(1)}s</small>
                            <button type="button" class="rm-att inline" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                          </div>
                        {:else if att.kind === 'ink_doodle' && att.blob_ref}
                          <figure class="ink-sketch-card">
                            <button type="button" class="rm-att" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                            <img src={att.blob_ref} alt={att.title} />
                            <figcaption>{att.title}</figcaption>
                          </figure>
                        {/if}
                      {/each}
                    </div>
                  {/if}

                  <!-- Folded Rice-Paper Secret Flap -->
                  {#if currentEntry.sealed_flap}
                    <div class={['secret-flap-pocket', flapOpen && 'unfolded']}>
                      <button
                        type="button"
                        class="flap-toggle"
                        onclick={() => (flapOpen = !flapOpen)}
                      >
                        <span>封 · {flapOpen ? 'Fold Secret Flap Shut' : 'Unfold Private Paper Flap'}</span>
                      </button>
                      {#if flapOpen}
                        <p class="flap-body">{currentEntry.sealed_flap}</p>
                      {/if}
                    </div>
                  {/if}
                </div>

                <div class="somatic-row">
                  <label class="body-line">
                    <span>身 Body</span>
                    <input
                      type="text"
                      value={currentEntry.body_feel}
                      placeholder="Warm hands, heavy eyes, quiet breath..."
                      oninput={(e) => patchCurrent({ body_feel: e.currentTarget.value })}
                    />
                  </label>
                  {#if currentEntry.tags.length > 0}
                    <div class="margin-tags">
                      {#each currentEntry.tags as tag (tag)}
                        <span>#{tag}</span>
                      {/each}
                    </div>
                  {/if}
                </div>
              {/if}

              <footer class="leaf-foot">
                <span class="kanji-folio">
                  {currentIndex + 1} / {spreads.length}
                </span>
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
                class="drag-peel-margin right"
                role="presentation"
                onpointerdown={(e) => startEdgeDrag('next', e)}
                onpointermove={moveEdgeDrag}
                onpointerup={endEdgeDrag}
                onpointercancel={endEdgeDrag}
                title="Drag left to turn forward"
              ></div>
            {/if}
          </section>
        {:else if activeTab === 'index'}
          <section class="washi-leaf left-leaf" aria-label="Table of Contents">
            <div class="washi-paper-bg" aria-hidden="true"></div>
            <div class="kyokaku-page">
              <span class="folio-sub">目次 · TABLE OF CONTENTS</span>
              <h2 class="tab-title">Chronicle of Folios</h2>
              <div class="toc-list">
                {#each spreads as item, idx (item.entry.id)}
                  <button
                    type="button"
                    class={['toc-item', idx === currentIndex && 'active']}
                    onclick={() => {
                      onSelectIndex(idx);
                      activeTab = 'spread';
                    }}
                  >
                    <span class="toc-date">{item.entry.entry_date}</span>
                    <span class="toc-name">{item.entry.title || 'Untitled Folio'}</span>
                    {#if item.entry.is_bookmarked}
                      <span class="toc-mark">栞</span>
                    {/if}
                  </button>
                {/each}
              </div>
              <button type="button" class="woodblock-btn" onclick={onNewSpread}>
                ＋ Bind New Daily Folio
              </button>
            </div>
          </section>

          {@render stitchedSpineGutter()}

          <section class="washi-leaf right-leaf" aria-label="Silk Ribbon Bookmarks">
            <div class="washi-paper-bg" aria-hidden="true"></div>
            <div class="kyokaku-page">
              <span class="folio-sub">栞 · PINNED SILK RIBBONS</span>
              <h2 class="tab-title">Bookmarked Spreads</h2>
              <div class="toc-list">
                {#each spreads.filter((s) => s.entry.is_bookmarked) as pinned (pinned.entry.id)}
                  <button
                    type="button"
                    class="toc-item"
                    onclick={() => jumpToEntry(pinned.entry.id)}
                  >
                    <span class="toc-date">{pinned.entry.entry_date}</span>
                    <span class="toc-name">{pinned.entry.title || 'Untitled Folio'}</span>
                    <span class="toc-mark">栞</span>
                  </button>
                {/each}
              </div>
            </div>
          </section>
        {:else if activeTab === 'search'}
          <section class="washi-leaf left-leaf" aria-label="Search Volume">
            <div class="washi-paper-bg" aria-hidden="true"></div>
            <div class="kyokaku-page">
              <span class="folio-sub">探 · LOCAL SQLITE FTS5</span>
              <h2 class="tab-title">Search Ink &amp; Memory</h2>
              <form
                class="search-bar"
                onsubmit={(e) => {
                  e.preventDefault();
                  void runSearch();
                }}
              >
                <input
                  type="search"
                  bind:value={searchQuery}
                  placeholder="Search words, feelings, or tags..."
                  aria-label="Search journal entries"
                />
                <button type="submit" class="woodblock-btn">
                  {searching ? 'Searching...' : 'Search'}
                </button>
              </form>
            </div>
          </section>

          {@render stitchedSpineGutter()}

          <section class="washi-leaf right-leaf" aria-label="Search Results">
            <div class="washi-paper-bg" aria-hidden="true"></div>
            <div class="kyokaku-page">
              <span class="folio-sub">RESULTS</span>
              <h2 class="tab-title">
                {searchHits.length} {searchHits.length === 1 ? 'Match' : 'Matches'}
              </h2>
              <div class="toc-list">
                {#each searchHits as hit (hit.entry_id)}
                  <button
                    type="button"
                    class="toc-item hit"
                    onclick={() => jumpToEntry(hit.entry_id)}
                  >
                    <div>
                      <span class="toc-date">{hit.entry_date}</span>
                      <strong>{hit.title || 'Untitled Folio'}</strong>
                      <p>{hit.snippet}</p>
                    </div>
                  </button>
                {/each}
              </div>
            </div>
          </section>
        {:else if activeTab === 'theme'}
          <section class="washi-leaf left-leaf" aria-label="Antique Paper Palettes">
            <div class="washi-paper-bg" aria-hidden="true"></div>
            <div class="kyokaku-page">
              <span class="folio-sub">墨 · ANTIQUE PAPER &amp; INK CRAFT</span>
              <h2 class="tab-title">Handmade Paper Palette</h2>
              <div class="palette-list">
                {#each themeList as item (item.id)}
                  <button
                    type="button"
                    class={['palette-card', book.theme === item.id && 'selected']}
                    onclick={() => onChangeTheme(item.id)}
                  >
                    <span
                      class="palette-chip"
                      style="background: {item.paperBase}; color: {item.inkPrimary}; border-color: {item.vermilion};"
                    >
                      {item.kanji}
                    </span>
                    <span class="palette-copy">
                      <strong>{item.name}</strong>
                      <small>{item.tagline}</small>
                    </span>
                  </button>
                {/each}
              </div>
            </div>
          </section>

          {@render stitchedSpineGutter()}

          <section class="washi-leaf right-leaf" aria-label="Sumi-e Masterwork Gallery">
            <div class="washi-paper-bg" aria-hidden="true"></div>
            <div class="kyokaku-page">
              <span class="folio-sub">山水 · 60FPS GPU SUMI-E MASTERWORKS</span>
              <h2 class="tab-title">Living Ink Gallery</h2>
              <div class="sumi-art-window gallery">
                <SumiAsciiCanvas
                  scene={activeScene}
                  theme={book.theme}
                  mode={asciiMode}
                  intensity={0.82}
                  densityScale={1.08}
                  ariaLabel="Interactive Sumi-e masterwork gallery preview"
                />
              </div>
              <div class="scene-picker">
                {#each sceneList as sc (sc.id)}
                  <button
                    type="button"
                    class={['scene-opt', activeScene === sc.id && 'selected']}
                    onclick={() => (sceneOverride = sc.id)}
                  >
                    <b>{sc.kanji}</b>
                    <span>{sc.name}</span>
                  </button>
                {/each}
              </div>
            </div>
          </section>
        {/if}

        <!-- 60fps Curved Cylindrical Page-Curl Physics Layer -->
        <PageCurlCanvas progress={curlProgress} direction={curlDirection} {palette} />
      </div>

      <!-- Right Folded Fukurotoji Multi-Leaf Stack -->
      <div class="fukurotoji-stack right" aria-hidden="true"></div>

      <!-- Peeking Dyed Washi Fore-Edge Navigation Slips -->
      <nav class="fore-edge-slips" aria-label="Book edge tabs">
        <button type="button" class={['edge-slip', activeTab === 'spread' && 'active']} onclick={() => (activeTab = 'spread')}>
          <b>頁</b>
          <span>Spread</span>
        </button>
        <button type="button" class={['edge-slip', activeTab === 'index' && 'active']} onclick={() => (activeTab = 'index')}>
          <b>目</b>
          <span>Index</span>
        </button>
        <button type="button" class={['edge-slip', activeTab === 'search' && 'active']} onclick={() => (activeTab = 'search')}>
          <b>探</b>
          <span>Search</span>
        </button>
        <button type="button" class={['edge-slip', activeTab === 'theme' && 'active']} onclick={() => (activeTab = 'theme')}>
          <b>墨</b>
          <span>Paper</span>
        </button>
        <button type="button" class="edge-slip shelf-slip" onclick={onOpenShelf}>
          <b>架</b>
          <span>Shelf</span>
        </button>
      </nav>
    </div>

    <!-- Curved Sculpted Bottom Fore-Edge Page Arch -->
    <div class="curved-foot-arch" aria-hidden="true">
      <div class="arch-half left"></div>
      <div class="arch-spine-dip"></div>
      <div class="arch-half right"></div>
    </div>
  </div>

  <!-- Slim Lacquered Suzuribako Calligraphy Workbench Rail -->
  {#if currentEntry}
    <SuzuribakoWorkbench
      entry={currentEntry}
      {asciiMode}
      {onChangeAsciiMode}
      onPatchEntry={patchCurrent}
      {onAddAttachment}
      onToggleBookmark={(mark) => onToggleBookmark(currentEntry.id, mark)}
      onBurnEntry={(hardWipe) => onBurnEntry(currentEntry.id, hardWipe)}
      {onNewSpread}
    />
  {/if}
</div>

<style>
  .sanctuary-desk {
    width: 100%;
    height: 100%;
    padding: 8px 66px 12px 22px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .desk-top-whisper {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0 6px;
    color: rgba(238, 222, 196, 0.72);
    font-size: 0.74rem;
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.85);
  }

  .whisper-link {
    background: none;
    border: none;
    color: rgba(242, 226, 198, 0.85);
    font-family: var(--font-serif);
    font-size: 0.76rem;
    cursor: pointer;
    padding: 2px 4px;
  }

  .whisper-link:hover {
    color: #fff2db;
  }

  .whisper-status {
    font-style: italic;
  }

  .open-wahon-book {
    position: relative;
    flex: 1;
    min-height: 0;
    padding: 8px 12px 9px;
    background-color: var(--cover-base);
    background-image:
      linear-gradient(0deg, var(--cloth-tint), var(--cloth-tint)),
      var(--cloth-url);
    background-size: cover;
    border-radius: 6px 9px 9px 6px;
    box-shadow:
      0 26px 60px var(--shadow-color),
      inset 0 1px 1px rgba(255, 244, 220, 0.16);
    display: flex;
    flex-direction: column;
  }

  .book-body-row {
    position: relative;
    flex: 1;
    min-height: 0;
    display: flex;
    align-items: stretch;
  }

  .shiori-ribbon {
    position: absolute;
    top: -10px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 18;
    width: 28px;
    height: 44px;
    border: none;
    background: linear-gradient(180deg, #7f1c16 0%, #b5322a 72%, #8c2019 100%);
    color: #fbf2e2;
    clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%);
    box-shadow: 0 8px 16px rgba(0, 0, 0, 0.48);
    cursor: pointer;
    padding-top: 7px;
    display: flex;
    justify-content: center;
    transition: height 0.22s ease;
  }

  .shiori-ribbon.pinned {
    height: 58px;
  }

  .fukurotoji-stack {
    width: 15px;
    background: repeating-linear-gradient(
      90deg,
      var(--page-stack) 0px,
      var(--paper-base) 1.6px,
      var(--paper-edge) 3.2px
    );
    border-top: 1px solid rgba(40, 24, 12, 0.25);
    border-bottom: 1px solid rgba(40, 24, 12, 0.3);
  }

  .fukurotoji-stack.left {
    border-radius: 5px 0 0 5px;
    box-shadow: inset -4px 0 7px rgba(32, 18, 8, 0.32);
  }

  .fukurotoji-stack.right {
    border-radius: 0 5px 5px 0;
    box-shadow: inset 4px 0 7px rgba(32, 18, 8, 0.32);
  }

  .curved-spread {
    position: relative;
    flex: 1;
    min-width: 0;
    display: grid;
    grid-template-columns: 1fr 46px 1fr;
    background: var(--paper-base);
    color: var(--ink-primary);
    overflow: hidden;
  }

  .washi-leaf {
    position: relative;
    padding: 13px 15px;
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
  }

  .washi-leaf.drop-highlight {
    outline: 2px dashed var(--vermilion);
    outline-offset: -8px;
  }

  /* Real 150-Year Kozo Washi Background Plate + Cylindrical Page Curvature Lighting */
  .washi-paper-bg {
    position: absolute;
    inset: 0;
    background-color: var(--paper-base);
    background-image:
      linear-gradient(0deg, var(--paper-tint), var(--paper-tint)),
      url('/assets/materials/washi_kozo.jpg');
    background-size: 100% 100%, cover;
    filter: var(--paper-filter);
    pointer-events: none;
    z-index: 0;
  }

  .left-leaf::after,
  .right-leaf::after {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 1;
  }

  /* Steep upward arch shadow right out of the stitched silk spine holes! */
  .left-leaf::after {
    background: linear-gradient(
      90deg,
      rgba(52, 34, 16, 0.14) 0%,
      rgba(255, 250, 236, 0.12) 26%,
      rgba(255, 252, 244, 0.16) 62%,
      rgba(48, 30, 14, 0.08) 86%,
      var(--paper-gutter) 100%
    );
  }

  .right-leaf::after {
    background: linear-gradient(
      90deg,
      var(--paper-gutter) 0%,
      rgba(48, 30, 14, 0.08) 14%,
      rgba(255, 252, 244, 0.16) 38%,
      rgba(255, 250, 236, 0.12) 74%,
      rgba(52, 34, 16, 0.14) 100%
    );
  }

  .kyokaku-page {
    position: relative;
    z-index: 2;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 11px 14px 9px;
    border: 1.5px solid rgba(46, 34, 22, 0.56);
    outline: 1px solid rgba(46, 34, 22, 0.2);
    outline-offset: -4px;
  }

  /* Visible Thread-Stitched Spine Margin Holding the Folded Signatures Together */
  .stitched-spine-gutter {
    position: relative;
    z-index: 4;
    background-color: var(--paper-edge);
    background-image:
      linear-gradient(
        90deg,
        rgba(38, 24, 12, 0.34) 0%,
        rgba(24, 14, 6, 0.52) 48%,
        rgba(12, 7, 3, 0.66) 50%,
        rgba(24, 14, 6, 0.50) 52%,
        rgba(38, 24, 12, 0.30) 100%
      ),
      url('/assets/materials/washi_kozo.jpg');
    background-size: 100% 100%, cover;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
  }

  .inner-thread-svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .hanshin-title {
    position: relative;
    z-index: 2;
    writing-mode: vertical-rl;
    font-size: 0.62rem;
    letter-spacing: 0.18em;
    color: var(--ink-primary);
    opacity: 0.58;
    max-height: 160px;
    overflow: hidden;
  }

  .hanshin-num {
    position: absolute;
    bottom: 14px;
    font-family: var(--font-mono);
    font-size: 0.58rem;
    color: var(--ink-primary);
    opacity: 0.58;
  }

  .page-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 1px solid var(--paper-rule);
    padding-bottom: 6px;
  }

  .head-date {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .kanji-side-mark {
    width: 28px;
    height: 28px;
    border: 1.5px solid var(--ink-muted);
    display: grid;
    place-items: center;
    font-size: 0.96rem;
    font-weight: 700;
    color: var(--ink-primary);
  }

  .kanji-side-mark.truth {
    border-color: var(--vermilion);
    color: var(--vermilion);
  }

  .head-date time,
  .truth-heading {
    display: block;
    font-size: 0.98rem;
    font-weight: 700;
    letter-spacing: 0.03em;
  }

  .folio-sub {
    display: block;
    font-family: var(--font-mono);
    font-size: 0.6rem;
    letter-spacing: 0.12em;
    color: var(--ink-muted);
    text-transform: uppercase;
  }

  /* Museum-Grade Sumi-e ASCII Print Multiplied Directly onto Washi */
  .sumi-art-window {
    position: relative;
    height: 184px;
    flex-shrink: 0;
    border-bottom: 1px solid var(--paper-rule);
    padding-bottom: 4px;
    overflow: hidden;
  }

  .sumi-art-window.gallery {
    height: 240px;
    border: 1px solid var(--paper-rule);
  }

  .art-colophon {
    position: absolute;
    right: 4px;
    bottom: 4px;
    font-family: var(--font-mono);
    font-size: 0.58rem;
    letter-spacing: 0.08em;
    color: var(--ink-muted);
    background: rgba(235, 224, 201, 0.76);
    padding: 1px 6px;
  }

  .ink-title-input {
    width: 100%;
    background: transparent;
    border: none;
    border-bottom: 1px solid var(--paper-rule);
    padding: 2px 0 5px;
    color: var(--ink-primary);
    font-family: var(--font-serif);
    font-size: 1.18rem;
    font-weight: 700;
    outline: none;
    mix-blend-mode: multiply;
    user-select: text;
  }

  .scrollable-ink-area {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding-right: 4px;
  }

  .washi-writing {
    width: 100%;
    min-height: 118px;
    flex: 1;
    resize: none;
    border: none;
    outline: none;
    background: repeating-linear-gradient(
      180deg,
      transparent 0px,
      transparent 27px,
      var(--paper-rule) 28px
    );
    color: var(--ink-primary);
    font-family: var(--font-serif);
    font-size: 0.94rem;
    line-height: 28px;
    padding: 1px 2px;
    mix-blend-mode: multiply;
    user-select: text;
  }

  .washi-writing.compact {
    min-height: 84px;
  }

  .emotion-marks {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    padding-bottom: 5px;
    border-bottom: 1px dashed var(--paper-rule);
  }

  .emo-mark {
    min-width: 100px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .emo-top {
    display: flex;
    justify-content: space-between;
    font-size: 0.72rem;
  }

  .emo-top small {
    font-family: var(--font-mono);
    font-size: 0.62rem;
    color: var(--ink-muted);
  }

  .emo-brush {
    height: 3px;
    background: var(--paper-rule);
  }

  .emo-brush i {
    display: block;
    height: 100%;
    background: linear-gradient(90deg, var(--vermilion), var(--ember-gold));
  }

  /* Placed Expressive Artifacts on the Washi Page */
  .placed-artifacts {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .washi-polaroid {
    position: relative;
    margin: 0;
    padding: 8px 10px 6px;
    background: rgba(248, 242, 228, 0.85);
    border: 1px solid rgba(74, 54, 34, 0.34);
    box-shadow: 2px 3px 8px rgba(34, 22, 10, 0.14);
  }

  .washi-polaroid pre {
    margin: 0;
    font-family: var(--font-mono);
    font-size: 0.48rem;
    line-height: 1.04;
    overflow-x: auto;
    color: var(--ink-primary);
  }

  .washi-polaroid figcaption,
  .ink-sketch-card figcaption {
    margin-top: 4px;
    font-size: 0.7rem;
    font-style: italic;
    color: var(--ink-muted);
  }

  .fusen-slip {
    position: relative;
    padding: 7px 22px 7px 10px;
    border-left: 3px solid rgba(46, 32, 18, 0.42);
    box-shadow: 2px 2px 6px rgba(34, 22, 10, 0.16);
    font-size: 0.78rem;
    font-style: italic;
    color: #211912;
  }

  .fusen-slip.ochre { background: rgba(232, 207, 160, 0.82); }
  .fusen-slip.sage { background: rgba(200, 214, 189, 0.82); }
  .fusen-slip.blush { background: rgba(232, 196, 190, 0.82); }
  .fusen-slip.indigo { background: rgba(196, 207, 222, 0.82); }

  .fusen-slip p {
    margin: 0;
  }

  .voice-strip {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 9px;
    border: 1px solid var(--paper-rule);
    background: rgba(120, 90, 56, 0.08);
    font-size: 0.74rem;
  }

  .voice-strip code {
    flex: 1;
    color: var(--vermilion);
    letter-spacing: 0.08em;
    font-size: 0.88rem;
  }

  .ink-sketch-card {
    position: relative;
    margin: 0;
    padding: 6px;
    border: 1px dashed var(--paper-rule);
  }

  .ink-sketch-card img {
    display: block;
    width: 100%;
    max-height: 110px;
    object-fit: contain;
    mix-blend-mode: multiply;
  }

  .rm-att {
    position: absolute;
    top: 3px;
    right: 5px;
    background: none;
    border: none;
    color: var(--ink-muted);
    cursor: pointer;
    font-size: 0.85rem;
  }

  .rm-att.inline {
    position: static;
  }

  .secret-flap-pocket {
    border: 1px dashed var(--vermilion);
    background: rgba(158, 43, 34, 0.06);
    padding: 7px 10px;
  }

  .flap-toggle {
    background: none;
    border: none;
    color: var(--vermilion);
    font-family: var(--font-serif);
    font-size: 0.76rem;
    cursor: pointer;
    padding: 0;
  }

  .flap-body {
    margin: 6px 0 0;
    font-size: 0.84rem;
    font-style: italic;
    color: var(--ink-primary);
  }

  .continuation-leaf {
    border-top: 1px dashed var(--paper-rule);
    padding-top: 6px;
  }

  .cont-label {
    font-family: var(--font-mono);
    font-size: 0.62rem;
    color: var(--ink-muted);
  }

  .ash-memorial,
  .capsule-sealed {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    gap: 8px;
    color: var(--ink-muted);
    font-style: italic;
  }

  .somatic-row {
    border-top: 1px solid var(--paper-rule);
    padding-top: 5px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .body-line {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 0.72rem;
    color: var(--ink-muted);
  }

  .body-line input {
    flex: 1;
    background: transparent;
    border: none;
    border-bottom: 1px dashed var(--paper-rule);
    color: var(--ink-primary);
    font-family: var(--font-serif);
    font-size: 0.82rem;
    outline: none;
    user-select: text;
  }

  .margin-tags {
    display: flex;
    gap: 7px;
    font-family: var(--font-mono);
    font-size: 0.64rem;
    color: var(--ink-muted);
  }

  .leaf-foot {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-top: 4px;
    border-top: 1px solid var(--paper-rule);
  }

  .turn-link {
    background: none;
    border: none;
    color: var(--ink-muted);
    font-family: var(--font-serif);
    font-size: 0.74rem;
    cursor: pointer;
    padding: 2px 4px;
  }

  .turn-link:hover:not(:disabled) {
    color: var(--vermilion);
  }

  .turn-link:disabled {
    opacity: 0.32;
    cursor: default;
  }

  .kanji-folio {
    font-size: 0.72rem;
    color: var(--ink-muted);
    letter-spacing: 0.08em;
  }

  .drag-peel-margin {
    position: absolute;
    top: 20px;
    bottom: 20px;
    width: 24px;
    z-index: 12;
    cursor: grab;
  }

  .drag-peel-margin.left { left: 0; }
  .drag-peel-margin.right { right: 0; }

  /* Peeking Dyed Washi Fore-Edge Navigation Slips */
  .fore-edge-slips {
    position: absolute;
    right: -56px;
    top: 20px;
    display: flex;
    flex-direction: column;
    gap: 7px;
    z-index: 8;
  }

  .edge-slip {
    width: 54px;
    padding: 7px 4px;
    background-color: var(--paper-edge);
    background-image: url('/assets/materials/washi_kozo.jpg');
    background-size: cover;
    border: 1px solid rgba(46, 30, 16, 0.36);
    border-left: none;
    border-radius: 0 3px 4px 0;
    color: var(--ink-muted);
    cursor: pointer;
    display: flex;
    flex-direction: column;
    align-items: center;
    box-shadow: 4px 4px 10px rgba(0, 0, 0, 0.38);
    transition: transform 0.16s ease;
  }

  .edge-slip b { font-size: 0.9rem; }
  .edge-slip span { font-family: var(--font-mono); font-size: 0.54rem; }
  .edge-slip.active { color: var(--vermilion); transform: translateX(5px); }
  .edge-slip.shelf-slip {
    margin-top: 12px;
    background: linear-gradient(90deg, #872018, #a82d23);
    color: #fbf2e3;
  }

  .curved-foot-arch {
    height: 9px;
    display: grid;
    grid-template-columns: 1fr 46px 1fr;
    padding: 0 15px;
  }

  .arch-half {
    background: repeating-linear-gradient(
      180deg,
      var(--paper-edge) 0px,
      var(--page-stack) 2px,
      rgba(28, 16, 8, 0.34) 4px
    );
    box-shadow: 0 4px 10px rgba(0, 0, 0, 0.45);
  }

  .arch-half.left { border-radius: 0 0 42% 4px / 0 0 6px 2px; }
  .arch-half.right { border-radius: 0 0 4px 42% / 0 0 2px 6px; }
  .arch-spine-dip {
    background: linear-gradient(180deg, rgba(20, 11, 5, 0.58), rgba(20, 11, 5, 0.12));
    border-radius: 0 0 50% 50%;
  }

  /* Secondary Tabs */
  .tab-title {
    margin: 0;
    font-size: 1.12rem;
    border-bottom: 1px solid var(--paper-rule);
    padding-bottom: 6px;
  }

  .toc-list {
    flex: 1;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .toc-item {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    text-align: left;
    padding: 8px 10px;
    background: rgba(255, 252, 244, 0.35);
    border: 1px solid var(--paper-rule);
    color: var(--ink-primary);
    font-family: var(--font-serif);
    cursor: pointer;
  }

  .toc-item.active,
  .toc-item:hover { border-color: var(--vermilion); }

  .toc-date { font-family: var(--font-mono); font-size: 0.68rem; color: var(--ink-muted); }
  .toc-name { flex: 1; font-size: 0.88rem; }
  .toc-mark { color: var(--vermilion); font-weight: 700; }

  .search-bar { display: flex; gap: 8px; }
  .search-bar input {
    flex: 1;
    padding: 7px 10px;
    border: 1px solid var(--paper-rule);
    background: rgba(255, 252, 244, 0.45);
    color: var(--ink-primary);
    font-family: var(--font-serif);
    user-select: text;
  }

  .woodblock-btn {
    background: transparent;
    border: 1px solid var(--vermilion);
    color: var(--vermilion);
    padding: 5px 12px;
    font-family: var(--font-serif);
    cursor: pointer;
  }

  .woodblock-btn:hover { background: var(--vermilion); color: #fbf2e3; }

  .palette-list { display: flex; flex-direction: column; gap: 9px; }
  .palette-card {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 10px;
    border: 1px solid var(--paper-rule);
    background: rgba(255, 252, 244, 0.32);
    color: var(--ink-primary);
    text-align: left;
    cursor: pointer;
  }
  .palette-card.selected { border-color: var(--vermilion); box-shadow: inset 0 0 0 1px var(--vermilion); }
  .palette-chip {
    width: 44px;
    height: 44px;
    border: 1.5px solid;
    display: grid;
    place-items: center;
    font-weight: 700;
    font-size: 0.82rem;
    flex-shrink: 0;
  }
  .palette-copy { display: flex; flex-direction: column; gap: 2px; }
  .palette-copy small { font-size: 0.72rem; color: var(--ink-muted); }

  .scene-picker {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 7px;
  }
  .scene-opt {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 6px 9px;
    border: 1px solid var(--paper-rule);
    background: rgba(255, 252, 244, 0.32);
    color: var(--ink-primary);
    font-family: var(--font-serif);
    font-size: 0.78rem;
    cursor: pointer;
  }
  .scene-opt.selected { border-color: var(--vermilion); color: var(--vermilion); }
</style>
