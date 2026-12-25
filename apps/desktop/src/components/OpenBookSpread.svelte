<script lang="ts">
  import { onDestroy } from 'svelte';
  import {
    convertPhotoToAscii,
    type AddAttachmentRequest,
    type Book,
    type BookTheme,
    type SearchHit,
    type SpreadBundle,
    type SpreadEntry,
    type SpreadSide,
    type SumiSceneKind,
  } from '../lib/bridge';
  import { playHankoStampSound, playPaperTurnSound } from '../lib/edoAudio';
  import { intensityToPetals, petalsToIntensity, stampForEmotion } from '../lib/edoStamps';
  import type { AsciiRenderMode } from '../lib/gpuAsciiEngine';
  import { BOOK_THEMES, COVER_FABRICS, SCENE_CATALOG, themeCssVars } from '../lib/themes';
  import HankoSeal from './HankoSeal.svelte';
  import PageCurlCanvas from './PageCurlCanvas.svelte';
  import SumiAsciiCanvas from './SumiAsciiCanvas.svelte';
  import SuzuribakoWorkbench from './SuzuribakoWorkbench.svelte';

  type MarginTab = 'spread' | 'index' | 'search' | 'theme';

  interface Props {
    book: Book;
    spreads: SpreadBundle[];
    currentIndex: number;
    activeTab: MarginTab;
    asciiMode: AsciiRenderMode;
    saveStatus: 'saved' | 'saving' | 'dirty';
    onChangeTab: (tab: MarginTab) => void;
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
    activeTab,
    asciiMode,
    saveStatus: _saveStatus,
    onChangeTab,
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
    onCloseCover: _onCloseCover,
    onOpenShelf,
  }: Props = $props();

  let flapOpen = $state(false);
  let searchQuery = $state('');
  let searchHits = $state<SearchHit[]>([]);
  let searching = $state(false);
  let previewScene = $state<SumiSceneKind>('bamboo_rain');
  let dragOverSide = $state<SpreadSide | null>(null);

  // Shoji Suzuribako Drawer state
  let boxOpen = $state(false);
  let boxSection = $state<'stamps' | 'artifacts' | 'rituals'>('stamps');
  let recentStampToast = $state<string | null>(null);
  let toastTimer: ReturnType<typeof setTimeout> | null = null;

  // Silky 60fps curved page-curl physics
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
  const themeList = Object.values(BOOK_THEMES);
  const sceneList = Object.values(SCENE_CATALOG);

  const isTimeCapsuleLocked = $derived.by(() => {
    const unlockAt = currentEntry?.time_capsule_unlock_at;
    if (!unlockAt) return false;
    return Date.parse(unlockAt) > Date.now();
  });

  function toggleSuzuribako(section?: 'stamps' | 'artifacts' | 'rituals') {
    if (!section) {
      boxOpen = false;
      return;
    }
    if (boxOpen && boxSection === section) {
      boxOpen = false;
    } else {
      boxSection = section;
      boxOpen = true;
    }
  }

  function showStampFeedback(label: string) {
    recentStampToast = `Stamped · ${label}`;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      recentStampToast = null;
    }, 1400);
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
      contrast: 1.35,
      brightness: 0,
      edge_boost: 0.4,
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
      onChangeTab('spread');
    }
  }

  function handleKeydown(event: KeyboardEvent) {
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (event.key === 'Escape' && boxOpen) {
      boxOpen = false;
      return;
    }
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (activeTab !== 'spread') return;
    if (event.key === 'ArrowLeft') triggerFlip('prev');
    if (event.key === 'ArrowRight') triggerFlip('next');
  }

  function toKanjiNumber(num: number): string {
    const digits = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
    return digits[num] ?? String(num);
  }

  onDestroy(() => {
    stopCurlAnimation();
    if (toastTimer) clearTimeout(toastTimer);
  });
</script>

<svelte:window onkeydown={handleKeydown} />

{#snippet fukurotojiCrease()}
  <div class="center-fold-crease" aria-hidden="true">
    <div class="hanshin-fish-tail top"></div>
    <span class="hanshin-book-name">{book.title}</span>
    <span class="hanshin-folio-num">{currentIndex + 1}/{spreads.length}</span>
    <div class="hanshin-fish-tail bottom"></div>
  </div>
{/snippet}

<div
  class="spread-sanctuary-wrap"
  style="
    {themeCssVars(palette)};
    --cover-base: {fabric.base};
  "
>
  {#if recentStampToast}
    <div class="floating-stamp-toast" role="status">{recentStampToast}</div>
  {/if}

  <!-- Physical Open Edo Wahon Book Centered in the Lantern Sanctuary -->
  <div class="open-wahon-shell">
    <div class="book-spread-row">
      {#if currentEntry}
        <button
          type="button"
          class={['shiori-ribbon', currentEntry.is_bookmarked && 'pinned']}
          onclick={() => onToggleBookmark(currentEntry.id, !currentEntry.is_bookmarked)}
          title={currentEntry.is_bookmarked ? 'Remove silk ribbon' : 'Pin crimson silk ribbon'}
          aria-label="Toggle silk bookmark"
        >
          <span>{currentEntry.is_bookmarked ? '栞' : '·'}</span>
        </button>
      {/if}

      <div class="fanned-pages left" aria-hidden="true"></div>

      <div class="spread-paper-body" bind:this={spreadFrameEl}>
        {#if activeTab === 'spread' && currentEntry && currentSummary}
          <!-- LEFT PAGE: 昼 THE DAY -->
          <section
            class={['washi-page left-page', dragOverSide === 'left_day' && 'drop-target']}
            aria-label="Left Page: The Day"
            ondragover={(e) => {
              e.preventDefault();
              dragOverSide = 'left_day';
            }}
            ondragleave={() => (dragOverSide = null)}
            ondrop={(e) => void handleFileDrop('left_day', e)}
          >
            <div class="kyokaku-inner">
              <header class="folio-head">
                <div class="folio-date-block">
                  <span class="woodblock-glyph">昼</span>
                  <div>
                    <time class="folio-date">{currentEntry.entry_date}</time>
                    <span class="folio-kicker">WHAT HAPPENED</span>
                  </div>
                </div>
                {#if currentEntry.hanko_stamp}
                  <button
                    type="button"
                    class="hanko-btn"
                    onclick={() => toggleSuzuribako('stamps')}
                    title="Change Hanko stamp in Suzuribako"
                  >
                    <HankoSeal glyph={currentEntry.hanko_stamp.glyph} size={38} />
                  </button>
                {/if}
              </header>

              <!-- Opaque Fast WebGL2 Sumi-e ASCII Artwork (Zero alpha/multiply GPU stall!) -->
              <div class="sumi-art-box">
                <SumiAsciiCanvas
                  scene={activeScene}
                  theme={book.theme}
                  mode={asciiMode}
                  intensity={currentSummary.scene_intensity}
                  densityScale={1.06}
                  paused={isTurning}
                  ariaLabel={`${activeSceneMeta.name} Sumi-e ASCII art`}
                />
                <span class="art-tanzaku">{activeSceneMeta.kanji} · {activeSceneMeta.name}</span>
              </div>

              {#if currentEntry.burned_at}
                <div class="ritual-state-box">
                  <span class="ritual-kanji">灰</span>
                  <p>This leaf was offered to the Impermanence Burn Ritual.</p>
                </div>
              {:else if isTimeCapsuleLocked}
                <div class="ritual-state-box">
                  <span class="ritual-kanji">封</span>
                  <p>Time Capsule sealed until {currentEntry.time_capsule_unlock_at?.slice(0, 10)}.</p>
                </div>
              {:else}
                <input
                  type="text"
                  class="entry-title-in"
                  value={currentEntry.title}
                  placeholder="Title this day…"
                  oninput={(e) => patchEntry({ title: e.currentTarget.value })}
                />

                <div class="washi-scroll-body">
                  <textarea
                    class="washi-lines"
                    value={currentEntry.day_narrative}
                    placeholder="What happened today? Drag & drop a photo onto this page to etch it into Sumi-ink ASCII…"
                    oninput={(e) => patchEntry({ day_narrative: e.currentTarget.value })}
                  ></textarea>

                  {#if leftAttachments.length > 0}
                    <div class="placed-items">
                      {#each leftAttachments as att (att.id)}
                        {#if att.kind === 'photo_ascii_polaroid'}
                          <figure class="washi-polaroid">
                            <button type="button" class="rm-item" onclick={() => void onDeleteAttachment(att.id)} title="Remove">×</button>
                            <pre>{att.ascii_payload}</pre>
                            <figcaption>{att.title}</figcaption>
                          </figure>
                        {:else if att.kind === 'margin_note'}
                          <aside class={['tanzaku-slip', att.title || 'ochre']}>
                            <button type="button" class="rm-item" onclick={() => void onDeleteAttachment(att.id)} title="Peel off">×</button>
                            <p>{att.ascii_payload}</p>
                          </aside>
                        {:else if att.kind === 'voice_memo'}
                          <div class="voice-card">
                            <span>♪ {att.title}</span>
                            <code>{att.ascii_payload}</code>
                            <small>{((att.duration_ms ?? 0) / 1000).toFixed(1)}s</small>
                            <button type="button" class="rm-item inline" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                          </div>
                        {:else if att.kind === 'ink_doodle' && att.blob_ref}
                          <figure class="sketch-card">
                            <button type="button" class="rm-item" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                            <img src={att.blob_ref} alt={att.title} />
                            <figcaption>{att.title}</figcaption>
                          </figure>
                        {/if}
                      {/each}
                    </div>
                  {/if}

                  {#each currentEntry.extra_pages as extra, idx (extra.page_number)}
                    <div class="overflow-leaf">
                      <span class="overflow-kicker">Continuation Leaf #{extra.page_number}</span>
                      <textarea
                        class="washi-lines compact"
                        value={extra.body}
                        placeholder="Continue writing on this overflow sheet…"
                        oninput={(e) => updateContinuationPage(idx, e.currentTarget.value)}
                      ></textarea>
                    </div>
                  {/each}
                </div>
              {/if}

              <footer class="folio-foot">
                <button
                  type="button"
                  class="turn-btn"
                  disabled={!canGoPrev}
                  onclick={() => triggerFlip('prev')}
                  aria-label="Flip to previous spread"
                >
                  ← Previous Folio
                </button>
                <span class="kanji-folio-no">第{toKanjiNumber(currentIndex + 1)}葉</span>
              </footer>
            </div>

            {#if canGoPrev}
              <div
                class="peel-zone left"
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

          <!-- RIGHT PAGE: 心 THE TRUTH (Curated Fine-Art Edo Medallions + Reflection) -->
          <section
            class={['washi-page right-page', dragOverSide === 'right_truth' && 'drop-target']}
            aria-label="Right Page: The Truth"
            ondragover={(e) => {
              e.preventDefault();
              dragOverSide = 'right_truth';
            }}
            ondragleave={() => (dragOverSide = null)}
            ondrop={(e) => void handleFileDrop('right_truth', e)}
          >
            <div class="kyokaku-inner">
              <header class="folio-head">
                <div class="folio-date-block">
                  <span class="woodblock-glyph truth">心</span>
                  <div>
                    <strong class="truth-title">How It Actually Felt</strong>
                    <span class="folio-kicker">
                      ENERGY {currentEntry.energy_level ?? 50} · CALM {currentEntry.calm_level ?? 50}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  class="dip-stamp-pill"
                  onclick={() => toggleSuzuribako('stamps')}
                >
                  ＋ Dip &amp; Stamp
                </button>
              </header>

              <!-- Curated Fine-Art Edo Medallions Stamped Straight onto the Washi Page! -->
              <div class="stamped-medallions-band" aria-label="Stamped feeling medallions">
                {#if stampedEmotions.length === 0}
                  <button
                    type="button"
                    class="empty-stamp-prompt"
                    onclick={() => toggleSuzuribako('stamps')}
                  >
                    Open the red <b>朱肉 Shuniku</b> dish to stamp Fine-Art Edo medallions onto this page…
                  </button>
                {:else}
                  {#each stampedEmotions as item (`${item.emo.kind}-${item.emo.label ?? ''}-${item.idx}`)}
                    <div
                      class="washi-medallion-stamp"
                      style="--tilt: {item.meta.tiltDeg}deg;"
                    >
                      <button
                        type="button"
                        class="charm-unpin"
                        onclick={() => removeEmotionStamp(item.idx)}
                        title="Lift stamp"
                        aria-label={`Remove ${item.emo.label ?? item.meta.label}`}
                      >
                        ×
                      </button>
                      <div class="medallion-frame">
                        <img src={item.meta.medallionUrl} alt={item.meta.artworkName} />
                      </div>
                      <span class="charm-caption">{item.emo.label ?? item.meta.label}</span>
                      <div class="charm-petals" aria-label={`${item.emo.label ?? item.meta.label} strength`}>
                        {#each [1, 2, 3, 4, 5] as p (p)}
                          <button
                            type="button"
                            class={['mini-petal', intensityToPetals(item.emo.intensity) >= p && 'lit']}
                            onclick={() => setEmotionPetals(item.idx, p)}
                            title={`${p * 20}%`}
                            aria-label={`Set ${item.emo.label ?? item.meta.label} to ${p * 20}%`}
                          ></button>
                        {/each}
                      </div>
                    </div>
                  {/each}
                {/if}
              </div>

              {#if !currentEntry.burned_at && !isTimeCapsuleLocked}
                <div class="washi-scroll-body">
                  <textarea
                    class="washi-lines truth-lines"
                    value={currentEntry.truth_narrative}
                    placeholder="Write what stayed beneath the surface…"
                    oninput={(e) => patchEntry({ truth_narrative: e.currentTarget.value })}
                  ></textarea>

                  {#if rightAttachments.length > 0}
                    <div class="placed-items">
                      {#each rightAttachments as att (att.id)}
                        {#if att.kind === 'photo_ascii_polaroid'}
                          <figure class="washi-polaroid">
                            <button type="button" class="rm-item" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                            <pre>{att.ascii_payload}</pre>
                            <figcaption>{att.title}</figcaption>
                          </figure>
                        {:else if att.kind === 'margin_note'}
                          <aside class={['tanzaku-slip', att.title || 'blush']}>
                            <button type="button" class="rm-item" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                            <p>{att.ascii_payload}</p>
                          </aside>
                        {:else if att.kind === 'voice_memo'}
                          <div class="voice-card">
                            <span>♪ {att.title}</span>
                            <code>{att.ascii_payload}</code>
                            <small>{((att.duration_ms ?? 0) / 1000).toFixed(1)}s</small>
                            <button type="button" class="rm-item inline" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                          </div>
                        {:else if att.kind === 'ink_doodle' && att.blob_ref}
                          <figure class="sketch-card">
                            <button type="button" class="rm-item" onclick={() => void onDeleteAttachment(att.id)}>×</button>
                            <img src={att.blob_ref} alt={att.title} />
                            <figcaption>{att.title}</figcaption>
                          </figure>
                        {/if}
                      {/each}
                    </div>
                  {/if}
                </div>

                {#if currentEntry.sealed_flap !== null}
                  <div class={['secret-flap-fold', flapOpen && 'unfolded']}>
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
                        class="flap-input"
                        rows="2"
                        value={currentEntry.sealed_flap}
                        oninput={(e) => patchEntry({ sealed_flap: e.currentTarget.value })}
                      ></textarea>
                    {/if}
                  </div>
                {/if}

                <div class="body-note-row">
                  <span class="body-kicker">身 Body</span>
                  <input
                    type="text"
                    class="body-in"
                    value={currentEntry.body_feel}
                    placeholder="Where did today live in your body?"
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
                <span class="page-count">{currentIndex + 1} / {spreads.length}</span>
                <button
                  type="button"
                  class="turn-btn"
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
                class="peel-zone right"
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
          <section class="washi-page left-page" aria-label="Table of Contents">
            <div class="kyokaku-inner">
              <span class="folio-kicker">目次 · TABLE OF CONTENTS</span>
              <h2 class="tab-heading">Chronicle of Folios</h2>
              <div class="index-list">
                {#each spreads as item, idx (item.entry.id)}
                  <button
                    type="button"
                    class={['index-row', idx === currentIndex && 'active']}
                    onclick={() => {
                      onSelectIndex(idx);
                      onChangeTab('spread');
                    }}
                  >
                    <span class="row-date">{item.entry.entry_date}</span>
                    <span class="row-title">{item.entry.title || 'Untitled Folio'}</span>
                    {#if item.entry.is_bookmarked}
                      <span class="row-pin">栞</span>
                    {/if}
                  </button>
                {/each}
              </div>
              <button type="button" class="edo-ink-btn" onclick={onNewSpread}>
                ＋ Bind New Daily Folio
              </button>
            </div>
          </section>

          {@render fukurotojiCrease()}

          <section class="washi-page right-page" aria-label="Silk Ribbon Bookmarks">
            <div class="kyokaku-inner">
              <span class="folio-kicker">栞 · PINNED SILK RIBBONS</span>
              <h2 class="tab-heading">Bookmarked Spreads</h2>
              <div class="index-list">
                {#each spreads.filter((s) => s.entry.is_bookmarked) as pinned (pinned.entry.id)}
                  <button type="button" class="index-row" onclick={() => jumpToEntry(pinned.entry.id)}>
                    <span class="row-date">{pinned.entry.entry_date}</span>
                    <span class="row-title">{pinned.entry.title || 'Untitled Folio'}</span>
                    <span class="row-pin">栞</span>
                  </button>
                {/each}
              </div>
            </div>
          </section>
        {:else if activeTab === 'search'}
          <section class="washi-page left-page" aria-label="Search Volume">
            <div class="kyokaku-inner">
              <span class="folio-kicker">探 · LOCAL SQLITE FTS5</span>
              <h2 class="tab-heading">Search Ink &amp; Memory</h2>
              <form
                class="search-form"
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
                <button type="submit" class="edo-ink-btn">
                  {searching ? 'Searching…' : 'Search'}
                </button>
              </form>
            </div>
          </section>

          {@render fukurotojiCrease()}

          <section class="washi-page right-page" aria-label="Search Results">
            <div class="kyokaku-inner">
              <span class="folio-kicker">RESULTS</span>
              <h2 class="tab-heading">
                {searchHits.length} {searchHits.length === 1 ? 'Match' : 'Matches'}
              </h2>
              <div class="index-list">
                {#each searchHits as hit (hit.entry_id)}
                  <button type="button" class="index-row hit" onclick={() => jumpToEntry(hit.entry_id)}>
                    <div>
                      <span class="row-date">{hit.entry_date}</span>
                      <strong>{hit.title || 'Untitled Folio'}</strong>
                      <p>{hit.snippet}</p>
                    </div>
                  </button>
                {/each}
              </div>
            </div>
          </section>
        {:else if activeTab === 'theme'}
          <section class="washi-page left-page" aria-label="Sanctuary Worlds & Washi">
            <div class="kyokaku-inner">
              <span class="folio-kicker">墨 · SANCTUARY WORLDS &amp; WASHI PAPER</span>
              <h2 class="tab-heading">Sanctuary Worlds</h2>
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
                      <strong>{item.name} · <em>{item.worldName}</em></strong>
                      <small>{item.tagline}</small>
                    </span>
                  </button>
                {/each}
              </div>
            </div>
          </section>

          {@render fukurotojiCrease()}

          <section class="washi-page right-page" aria-label="Sumi-e Masterwork Gallery">
            <div class="kyokaku-inner">
              <span class="folio-kicker">山水 · GPU SUMI-E MASTERWORKS</span>
              <h2 class="tab-heading">Living Ink Gallery</h2>
              <div class="sumi-art-box gallery">
                <SumiAsciiCanvas
                  scene={previewScene}
                  theme={book.theme}
                  mode={asciiMode}
                  intensity={0.85}
                  densityScale={1.08}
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

      <div class="fanned-pages right" aria-hidden="true"></div>

      <!-- Protruding Cream Washi Edge Index Slips -->
      <nav class="edge-index-slips" aria-label="Book Margin Slips">
        <button type="button" class={['edge-slip', activeTab === 'spread' && 'active']} onclick={() => onChangeTab('spread')}>
          <span>頁</span>
          <small>Spread</small>
        </button>
        <button type="button" class={['edge-slip', activeTab === 'index' && 'active']} onclick={() => onChangeTab('index')}>
          <span>目</span>
          <small>Index</small>
        </button>
        <button type="button" class={['edge-slip', activeTab === 'search' && 'active']} onclick={() => onChangeTab('search')}>
          <span>探</span>
          <small>Search</small>
        </button>
        <button type="button" class={['edge-slip', activeTab === 'theme' && 'active']} onclick={() => onChangeTab('theme')}>
          <span>墨</span>
          <small>Paper</small>
        </button>
        <button type="button" class="edge-slip shelf" onclick={onOpenShelf}>
          <span>架</span>
          <small>Shelf</small>
        </button>
      </nav>
    </div>
  </div>

  {#if currentEntry}
    <SuzuribakoWorkbench
      entry={currentEntry}
      {asciiMode}
      isOpen={boxOpen}
      activeSection={boxSection}
      onToggleOpen={toggleSuzuribako}
      {onChangeAsciiMode}
      onPatchEntry={patchEntry}
      {onAddAttachment}
      {onBurnEntry}
      onStampFx={showStampFeedback}
    />
  {/if}
</div>

<style>
  .spread-sanctuary-wrap {
    position: relative;
    width: 100%;
    height: 100%;
    padding: 2px 16px 2px 16px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }

  .floating-stamp-toast {
    position: absolute;
    top: 4px;
    right: 74px;
    z-index: 40;
    padding: 4px 12px;
    border-radius: 99px;
    background: var(--shoji-bg);
    border: 1px solid var(--accent-glow);
    color: var(--accent-2);
    font-family: var(--font-serif);
    font-size: 11.5px;
    box-shadow: 0 8px 20px rgba(0, 0, 0, 0.4);
  }

  .open-wahon-shell {
    position: relative;
    width: min(1070px, 95%);
    flex: 1;
    min-height: 0;
    display: flex;
  }

  .book-spread-row {
    position: relative;
    flex: 1;
    min-height: 0;
    display: flex;
    align-items: stretch;
  }

  .shiori-ribbon {
    position: absolute;
    top: -4px;
    left: calc(50% - 24px);
    transform: translateX(-50%);
    width: 24px;
    height: 34px;
    background: linear-gradient(180deg, #b8372a, #8a2219);
    border: none;
    color: #fbf2e4;
    font-family: var(--font-display);
    font-size: 0.72rem;
    clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%);
    cursor: pointer;
    z-index: 30;
    transition: height 0.2s var(--ease);
  }

  .shiori-ribbon.pinned {
    height: 48px;
  }

  .fanned-pages {
    width: 10px;
    margin: 4px 0;
    flex-shrink: 0;
    background: repeating-linear-gradient(
      90deg,
      var(--page-stack) 0px,
      var(--paper-base) 1.5px,
      #cbbfa8 2.4px,
      var(--paper-base) 3.8px
    );
  }

  .fanned-pages.left {
    border-radius: 3px 0 0 3px;
    border-left: 3px solid var(--cover-base);
  }

  .fanned-pages.right {
    border-radius: 0 3px 3px 0;
    border-right: 3px solid var(--cover-base);
  }

  .spread-paper-body {
    position: relative;
    flex: 1;
    min-width: 0;
    min-height: 0;
    display: grid;
    grid-template-columns: 1fr 22px 1fr;
    background-color: var(--paper-base);
    background-image:
      linear-gradient(0deg, var(--paper-tint), var(--paper-tint)),
      url('/assets/materials/edo_washi_page.jpg');
    background-size: 100% 100%, cover;
    border-top: 2px solid var(--cover-base);
    border-bottom: 3px solid var(--cover-base);
    border-radius: 2px;
    box-shadow: 0 24px 56px rgba(0, 0, 0, 0.56);
    overflow: hidden;
  }

  .washi-page {
    position: relative;
    padding: 13px 16px 11px;
    color: var(--ink-primary);
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  .left-page {
    background: linear-gradient(90deg, rgba(64, 48, 30, 0.05) 0%, transparent 10%, transparent 86%, rgba(44, 32, 18, 0.14) 100%);
  }

  .right-page {
    background: linear-gradient(90deg, rgba(44, 32, 18, 0.14) 0%, transparent 14%, transparent 90%, rgba(64, 48, 30, 0.05) 100%);
  }

  .washi-page.drop-target {
    box-shadow: inset 0 0 0 2px var(--vermilion);
  }

  .kyokaku-inner {
    flex: 1;
    min-height: 0;
    border: 1.5px solid rgba(34, 26, 20, 0.58);
    outline: 1px solid rgba(34, 26, 20, 0.22);
    outline-offset: -4px;
    padding: 12px 15px 9px;
    display: flex;
    flex-direction: column;
    gap: 7px;
    overflow: hidden;
  }

  .center-fold-crease {
    position: relative;
    background: linear-gradient(
      90deg,
      rgba(48, 34, 20, 0.16) 0%,
      rgba(28, 18, 10, 0.34) 48%,
      rgba(28, 18, 10, 0.34) 52%,
      rgba(48, 34, 20, 0.14) 100%
    );
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    padding: 24px 0;
  }

  .hanshin-fish-tail {
    width: 9px;
    height: 13px;
    background: rgba(34, 26, 20, 0.42);
    clip-path: polygon(0 0, 100% 0, 100% 70%, 50% 100%, 0 70%);
  }

  .hanshin-fish-tail.bottom {
    transform: rotate(180deg);
  }

  .hanshin-book-name {
    writing-mode: vertical-rl;
    font-family: var(--font-display);
    font-size: 0.6rem;
    letter-spacing: 0.2em;
    color: rgba(34, 26, 20, 0.44);
  }

  .hanshin-folio-num {
    font-family: var(--font-mono);
    font-size: 0.54rem;
    color: rgba(34, 26, 20, 0.48);
  }

  .folio-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }

  .folio-date-block {
    display: flex;
    align-items: center;
    gap: 9px;
  }

  .woodblock-glyph {
    width: 28px;
    height: 28px;
    border: 1.5px solid var(--ink-primary);
    display: grid;
    place-items: center;
    font-family: var(--font-display);
    font-size: 0.92rem;
    font-weight: 600;
  }

  .woodblock-glyph.truth {
    border-color: var(--vermilion);
    color: var(--vermilion);
  }

  .folio-date,
  .truth-title {
    display: block;
    font-family: var(--font-display);
    font-size: 0.96rem;
    font-weight: 600;
  }

  .folio-kicker {
    display: block;
    font-family: var(--font-mono);
    font-size: 0.56rem;
    letter-spacing: 0.14em;
    color: var(--ink-muted);
  }

  .hanko-btn {
    appearance: none;
    background: none;
    border: none;
    padding: 0;
    cursor: pointer;
    transition: transform 0.14s var(--ease);
  }

  .hanko-btn:hover {
    transform: scale(1.06) rotate(-3deg);
  }

  .dip-stamp-pill {
    background: rgba(181, 58, 45, 0.08);
    border: 1.2px solid rgba(181, 58, 45, 0.46);
    color: var(--vermilion);
    font-family: var(--font-serif);
    font-size: 0.72rem;
    font-weight: 600;
    padding: 4px 10px;
    border-radius: 6px;
    cursor: pointer;
    transition: background 0.16s ease, color 0.16s ease;
  }

  .dip-stamp-pill:hover {
    background: var(--vermilion);
    color: #fff8ee;
  }

  .sumi-art-box {
    position: relative;
    height: 158px;
    flex-shrink: 0;
    border-top: 1px solid rgba(34, 26, 20, 0.22);
    border-bottom: 1px solid rgba(34, 26, 20, 0.22);
    overflow: hidden;
  }

  .sumi-art-box.gallery {
    height: 236px;
  }

  .art-tanzaku {
    position: absolute;
    right: 4px;
    bottom: 4px;
    font-family: var(--font-serif);
    font-size: 0.62rem;
    color: var(--ink-muted);
    background: rgba(245, 237, 224, 0.92);
    padding: 1px 7px;
    border: 1px solid rgba(58, 44, 30, 0.24);
  }

  /* Curated Fine-Art Edo Medallions Stamped onto Washi */
  .stamped-medallions-band {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    flex-wrap: wrap;
    min-height: 98px;
    padding: 4px 2px 8px;
    border-bottom: 1px dashed rgba(34, 26, 20, 0.2);
  }

  .empty-stamp-prompt {
    width: 100%;
    padding: 18px 12px;
    background: transparent;
    border: 1px dashed rgba(181, 58, 45, 0.42);
    color: var(--ink-muted);
    font-family: var(--font-serif);
    font-size: 0.78rem;
    font-style: italic;
    cursor: pointer;
  }

  .washi-medallion-stamp {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    transform: rotate(var(--tilt, 0deg));
    animation: stampThump 0.26s var(--ease);
    will-change: transform;
  }

  @keyframes stampThump {
    0% {
      opacity: 0;
      transform: scale(1.22) rotate(var(--tilt, 0deg));
    }
    70% {
      opacity: 1;
      transform: scale(0.96) rotate(var(--tilt, 0deg));
    }
    100% {
      opacity: 1;
      transform: scale(1) rotate(var(--tilt, 0deg));
    }
  }

  .medallion-frame {
    width: 64px;
    height: 64px;
    border-radius: 4px;
    overflow: hidden;
    border: 1px solid rgba(34, 26, 20, 0.34);
    box-shadow: 0 3px 8px rgba(30, 22, 14, 0.14);
  }

  .medallion-frame img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .charm-caption {
    font-family: var(--font-serif);
    font-size: 0.66rem;
    font-weight: 600;
    color: var(--ink-primary);
  }

  .charm-petals {
    display: flex;
    gap: 3px;
  }

  .mini-petal {
    width: 7.5px;
    height: 7.5px;
    border-radius: 50% 50% 50% 0;
    transform: rotate(-45deg);
    border: 1px solid var(--vermilion);
    background: transparent;
    padding: 0;
    cursor: pointer;
  }

  .mini-petal.lit {
    background: var(--vermilion);
  }

  .charm-unpin {
    position: absolute;
    top: -4px;
    right: -4px;
    width: 17px;
    height: 17px;
    border-radius: 50%;
    border: 1px solid rgba(58, 44, 30, 0.3);
    background: #fbf5e9;
    color: var(--ink-muted);
    font-size: 0.72rem;
    line-height: 1;
    cursor: pointer;
    opacity: 0;
    transition: opacity 0.14s ease;
    z-index: 2;
  }

  .washi-medallion-stamp:hover .charm-unpin {
    opacity: 1;
  }

  .entry-title-in {
    width: 100%;
    border: none;
    background: transparent;
    color: var(--ink-primary);
    font-family: var(--font-display);
    font-size: 1.18rem;
    font-weight: 600;
    outline: none;
    user-select: text;
  }

  .washi-scroll-body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-right: 4px;
  }

  .washi-lines {
    width: 100%;
    min-height: 145px;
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

  .washi-lines.truth-lines {
    min-height: 170px;
  }

  .washi-lines.compact {
    min-height: 80px;
  }

  .placed-items {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .washi-polaroid,
  .sketch-card {
    position: relative;
    margin: 0;
    padding: 8px 8px 6px;
    background: #fbf6eb;
    border: 1px solid rgba(46, 36, 26, 0.32);
  }

  .washi-polaroid pre {
    margin: 0;
    font-family: var(--font-mono);
    font-size: 0.44rem;
    line-height: 1.02;
    overflow: hidden;
  }

  .sketch-card img {
    display: block;
    width: 100%;
    max-height: 110px;
    object-fit: contain;
  }

  .washi-polaroid figcaption,
  .sketch-card figcaption {
    margin-top: 4px;
    font-family: var(--font-brand);
    font-size: 0.84rem;
    font-style: italic;
    color: var(--ink-muted);
    text-align: center;
  }

  .tanzaku-slip {
    position: relative;
    padding: 7px 24px 7px 11px;
    border-left: 3px solid var(--vermilion);
    font-family: var(--font-serif);
    font-size: 0.78rem;
    font-style: italic;
  }

  .tanzaku-slip.blush { background: rgba(243, 210, 204, 0.8); }
  .tanzaku-slip.ochre { background: rgba(240, 221, 181, 0.8); }
  .tanzaku-slip.sage { background: rgba(214, 226, 205, 0.8); }
  .tanzaku-slip.indigo { background: rgba(211, 221, 232, 0.8); }
  .tanzaku-slip p { margin: 0; }

  .voice-card {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 5px 9px;
    background: rgba(255, 250, 240, 0.72);
    border: 1px solid rgba(58, 44, 30, 0.25);
    font-size: 0.72rem;
  }

  .voice-card code {
    flex: 1;
    color: var(--vermilion);
    font-family: var(--font-mono);
  }

  .rm-item {
    position: absolute;
    top: 3px;
    right: 4px;
    background: none;
    border: none;
    color: var(--ink-muted);
    cursor: pointer;
  }

  .rm-item.inline {
    position: static;
  }

  .overflow-leaf {
    padding-top: 6px;
    border-top: 1px dashed var(--paper-rule);
  }

  .overflow-kicker {
    font-family: var(--font-mono);
    font-size: 0.58rem;
    color: var(--vermilion);
  }

  .secret-flap-fold {
    border: 1px dashed rgba(181, 58, 45, 0.45);
    background: rgba(181, 58, 45, 0.05);
    padding: 6px 9px;
  }

  .flap-toggle {
    background: none;
    border: none;
    padding: 0;
    color: var(--vermilion);
    font-family: var(--font-serif);
    font-size: 0.73rem;
    cursor: pointer;
  }

  .flap-input {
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

  .body-note-row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-top: 5px;
    border-top: 1px solid var(--paper-rule);
  }

  .body-kicker {
    font-family: var(--font-display);
    font-size: 0.72rem;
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
    font-size: 0.72rem;
    color: var(--ink-muted);
  }

  .turn-btn {
    background: none;
    border: none;
    color: var(--ink-primary);
    font-family: var(--font-serif);
    font-size: 0.74rem;
    cursor: pointer;
  }

  .turn-btn:disabled {
    opacity: 0.34;
    cursor: default;
  }

  .peel-zone {
    position: absolute;
    top: 14px;
    bottom: 36px;
    width: 24px;
    z-index: 10;
    cursor: grab;
  }

  .peel-zone.left { left: 0; }
  .peel-zone.right { right: 0; }

  .ritual-state-box {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    text-align: center;
    color: var(--ink-muted);
  }

  .ritual-kanji {
    font-family: var(--font-display);
    font-size: 2rem;
    color: var(--vermilion);
  }

  .edge-index-slips {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 18px 0 0;
    margin-left: -1px;
    z-index: 6;
  }

  .edge-slip {
    width: 44px;
    padding: 7px 4px;
    background-color: #f4ecdc;
    background-image: url('/assets/materials/edo_washi_page.jpg');
    background-size: cover;
    border: 1px solid rgba(54, 42, 30, 0.44);
    border-left: none;
    border-radius: 0 5px 5px 0;
    color: #261d16;
    font-family: var(--font-display);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1px;
    cursor: pointer;
    box-shadow: 4px 5px 14px rgba(0, 0, 0, 0.36);
    transition: transform 0.16s var(--ease);
  }

  .edge-slip span { font-size: 0.9rem; font-weight: 600; }
  .edge-slip small { font-family: var(--font-sans); font-size: 0.56rem; opacity: 0.78; }

  .edge-slip:hover,
  .edge-slip.active {
    transform: translate3d(4px, 0, 0);
    border-color: var(--vermilion);
  }

  .edge-slip.active span { color: var(--vermilion); }

  .edge-slip.shelf {
    margin-top: 8px;
    background: #b53a2d;
    color: #fff8ee;
    border-color: #8c271d;
  }

  .tab-heading {
    margin: 0;
    font-family: var(--font-display);
    font-size: 1.2rem;
  }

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
    background: rgba(255, 252, 244, 0.56);
    border: 1px solid rgba(58, 44, 30, 0.24);
    border-radius: 4px;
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
    background: rgba(181, 58, 45, 0.08);
  }

  .row-date {
    font-family: var(--font-mono);
    font-size: 0.66rem;
    color: var(--ink-muted);
  }

  .row-title { flex: 1; font-weight: 600; font-size: 0.86rem; }
  .row-pin { color: var(--vermilion); }
  .index-row.hit p { margin: 3px 0 0; font-size: 0.74rem; color: var(--ink-muted); }

  .palette-swatch {
    width: 60px;
    height: 44px;
    border: 1.5px solid;
    display: grid;
    place-items: center;
    font-family: var(--font-display);
    font-size: 0.84rem;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .palette-meta {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .palette-meta em {
    font-family: var(--font-brand);
    font-weight: 500;
    color: var(--vermilion);
  }

  .palette-meta small { font-size: 0.7rem; color: var(--ink-muted); }

  .search-form {
    display: flex;
    gap: 8px;
  }

  .search-form input {
    flex: 1;
    background: rgba(255, 252, 245, 0.85);
    border: 1px solid rgba(58, 44, 30, 0.34);
    padding: 7px 10px;
    font-family: var(--font-serif);
    font-size: 0.85rem;
    user-select: text;
  }

  .edo-ink-btn {
    background: #241c16;
    color: #fbf4e6;
    border: none;
    padding: 7px 14px;
    font-family: var(--font-serif);
    font-size: 0.78rem;
    cursor: pointer;
  }

  .scene-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
  }

  .scene-btn {
    text-align: left;
    background: rgba(255, 252, 244, 0.56);
    border: 1px solid rgba(58, 44, 30, 0.25);
    padding: 6px 9px;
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
    background: rgba(181, 58, 45, 0.1);
    color: var(--vermilion);
    font-weight: 600;
  }

  .sc-kanji { font-family: var(--font-display); font-weight: 600; }
</style>
