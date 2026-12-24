<script lang="ts">
  import { onDestroy } from 'svelte';
  import type {
    Book,
    BookTheme,
    SearchHit,
    SpreadBundle,
    SpreadEntry,
    SumiSceneKind,
  } from '../lib/bridge';
  import { getAsanohaSilkPattern, getWashiPaperTexture } from '../lib/edoMaterials';
  import {
    BOOK_THEMES,
    COVER_FABRICS,
    SCENE_LABELS,
    themeCssVars,
  } from '../lib/themes';
  import HankoSeal from './HankoSeal.svelte';
  import PageCurlCanvas from './PageCurlCanvas.svelte';
  import SumiAsciiCanvas from './SumiAsciiCanvas.svelte';

  type BookTab = 'spread' | 'index' | 'search' | 'theme';

  interface Props {
    book: Book;
    spreads: SpreadBundle[];
    currentIndex: number;
    saveStatus: 'saved' | 'saving' | 'dirty';
    onSelectIndex: (index: number) => void;
    onUpdateEntry: (entry: SpreadEntry) => void;
    onNewSpread: () => void;
    onToggleBookmark: (entryId: string, bookmarked: boolean) => void;
    onSearch: (query: string) => Promise<SearchHit[]>;
    onChangeTheme: (theme: BookTheme) => void;
    onCloseCover: () => void;
    onOpenShelf: () => void;
    onMinimize: () => void;
    onCloseWindow: () => void;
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
    onSearch,
    onChangeTheme,
    onCloseCover,
    onOpenShelf,
    onMinimize,
    onCloseWindow,
  }: Props = $props();

  let activeTab = $state<BookTab>('spread');
  let sceneOverride = $state<SumiSceneKind | null>(null);
  let searchQuery = $state('');
  let searchHits = $state<SearchHit[]>([]);
  let searching = $state(false);

  // 60fps curved page-curl physics state (supports both click-turn and real pointer drag!)
  let spreadEl: HTMLDivElement | undefined = $state();
  let curlDirection = $state<'next' | 'prev' | null>(null);
  let curlProgress = $state(0);
  let draggingCurl = false;
  let animRaf = 0;

  const palette = $derived(BOOK_THEMES[book.theme]);
  const fabric = $derived(COVER_FABRICS[book.cover_fabric]);
  const washiTex = $derived(getWashiPaperTexture(palette.isDark));
  const brocadePattern = $derived(getAsanohaSilkPattern(fabric.border));

  const currentBundle = $derived(spreads[currentIndex] ?? null);
  const currentEntry = $derived(currentBundle?.entry ?? null);
  const activeScene = $derived<SumiSceneKind>(
    sceneOverride ?? currentBundle?.emotion_summary.scene ?? 'mist_mountains',
  );
  const sceneIntensity = $derived(currentBundle?.emotion_summary.scene_intensity ?? 0.72);

  const canGoPrev = $derived(currentIndex > 0);
  const canGoNext = $derived(currentIndex < spreads.length - 1);

  const themeList = Object.values(BOOK_THEMES);
  const sceneKeys = Object.keys(SCENE_LABELS) as SumiSceneKind[];

  function stopCurlAnimation() {
    if (animRaf) {
      cancelAnimationFrame(animRaf);
      animRaf = 0;
    }
  }

  /**
   * Smooth 60fps spring-eased curved leaf turn from `fromProgress` to `toProgress`.
   */
  function animateCurl(
    dir: 'next' | 'prev',
    fromProgress: number,
    toProgress: number,
    commitOnEnd: boolean,
  ) {
    stopCurlAnimation();
    curlDirection = dir;
    const durationMs = Math.max(180, Math.abs(toProgress - fromProgress) * 440);
    let startMs: number | null = null;
    let swapped = false;

    const tick = (now: number) => {
      if (startMs === null) startMs = now;
      const u = Math.min(1, Math.max(0, (now - startMs) / durationMs));
      // Cubic ease-in-out for physical weighted rice-paper momentum
      const eased = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      curlProgress = fromProgress + (toProgress - fromProgress) * eased;

      // Swap underlying spread text cleanly right as the curved page passes over the spine!
      if (commitOnEnd && !swapped && curlProgress >= 0.52) {
        swapped = true;
        const target = dir === 'next' ? currentIndex + 1 : currentIndex - 1;
        onSelectIndex(target);
        sceneOverride = null;
      }

      if (u < 1) {
        animRaf = requestAnimationFrame(tick);
      } else {
        if (commitOnEnd && !swapped) {
          const target = dir === 'next' ? currentIndex + 1 : currentIndex - 1;
          onSelectIndex(target);
          sceneOverride = null;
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

<div
  class="open-desk"
  style="
    {themeCssVars(palette)};
    --cover-base: {fabric.base};
    --cover-accent: {fabric.accent};
    --cover-stitch: {fabric.stitch};
    --cover-border: {fabric.border};
    --brocade-url: {brocadePattern};
    --washi-url: url('{washiTex}');
  "
>
  <!-- Sculpted Outer Silk-Bound Book Boards -->
  <div class="wahon-boards">
    <!-- Whisper-subtle top cover rim (replaces generic desktop app bar) -->
    <div class="board-top-rim" data-tauri-drag-region>
      <button type="button" class="rim-ink-btn" onclick={onCloseCover} title="Close cover">
        ← Close Volume
      </button>
      <span class="rim-meta">
        {#if saveStatus === 'saving'}
          Inking...
        {:else if saveStatus === 'dirty'}
          Wet ink
        {:else}
          {book.title} · Saved
        {/if}
      </span>
      <div class="rim-win-group">
        <button type="button" class="rim-ink-btn" onclick={onMinimize} aria-label="Minimize window">
          ─
        </button>
        <button type="button" class="rim-ink-btn" onclick={onCloseWindow} aria-label="Close window">
          ×
        </button>
      </div>
    </div>

    <!-- Physical Open Book Block -->
    <div class="book-chassis">
      <!-- Hanging Crimson Silk Shiori Ribbon Bookmark -->
      {#if currentEntry}
        <button
          type="button"
          class={['shiori-ribbon', currentEntry.is_bookmarked && 'pinned']}
          onclick={() => onToggleBookmark(currentEntry.id, !currentEntry.is_bookmarked)}
          title={currentEntry.is_bookmarked ? 'Unpin silk ribbon bookmark' : 'Pin silk ribbon bookmark'}
          aria-label="Toggle ribbon bookmark"
        >
          <span>{currentEntry.is_bookmarked ? '栞' : '·'}</span>
        </button>
      {/if}

      <!-- Multi-Sheet Stacked Paper Thickness (Left) -->
      <div class="deckle-stack left" aria-hidden="true"></div>

      <!-- Sculpted Curved Open Two-Page Washi Spread -->
      <div class="curved-spread" bind:this={spreadEl}>
        {#if activeTab === 'spread' && currentEntry}
          <!-- LEFT PAGE: THE DAY ("What Happened") -->
          <section class="washi-page left-leaf" aria-label="Left Page: The Day">
            <div class="kyokaku-frame">
              <header class="folio-head">
                <div class="date-block">
                  <span class="woodblock-kicker">THE DAY · WHAT HAPPENED</span>
                  <time>{currentEntry.entry_date}</time>
                </div>
                <HankoSeal
                  glyph={currentEntry.hanko_stamp?.glyph ?? book.seal_inscription}
                  size={44}
                  title={currentEntry.hanko_stamp?.caption ?? 'Entry Seal'}
                />
              </header>

              <!-- Centerpiece 60fps WebGL2 High-Render Sumi-e ASCII Painting -->
              <div class="sumi-painting-frame">
                <SumiAsciiCanvas
                  scene={activeScene}
                  theme={book.theme}
                  intensity={sceneIntensity}
                  densityScale={1.06}
                  ariaLabel={`Sumi-e ${SCENE_LABELS[activeScene].name} ASCII scene`}
                />
                <span class="painting-cartouche">
                  {SCENE_LABELS[activeScene].kanji} · {SCENE_LABELS[activeScene].name}
                </span>
              </div>

              <input
                type="text"
                class="brush-title-input"
                value={currentEntry.title}
                placeholder="Inscribe a title for this day..."
                aria-label="Spread title"
                oninput={(e) => patchCurrent({ title: e.currentTarget.value })}
              />

              <textarea
                class="washi-editor"
                value={currentEntry.day_narrative}
                placeholder="Write what happened today — sights, moments, voices..."
                aria-label="What happened today"
                oninput={(e) => patchCurrent({ day_narrative: e.currentTarget.value })}
              ></textarea>

              <footer class="folio-foot left-foot">
                <button
                  type="button"
                  class="peel-corner prev"
                  disabled={!canGoPrev}
                  onclick={() => triggerFlip('prev')}
                  aria-label="Flip to previous spread"
                  title={canGoPrev ? 'Click or drag left edge to turn back' : 'First folio'}
                >
                  ← Previous Folio
                </button>
                <span class="folio-num">第{toKanjiNumber(currentIndex + 1)}葉</span>
              </footer>
            </div>

            <!-- Interactive drag-to-peel left margin zone -->
            {#if canGoPrev}
              <div
                class="drag-peel-zone left"
                role="presentation"
                onpointerdown={(e) => startEdgeDrag('prev', e)}
                onpointermove={moveEdgeDrag}
                onpointerup={endEdgeDrag}
                onpointercancel={endEdgeDrag}
                title="Drag right to peel page backward"
              ></div>
            {/if}
          </section>

          <!-- CENTER HASHIRA SPINE & BRAIDED SILK BINDING STITCHES -->
          <div class="hashira-spine" aria-hidden="true">
            <span class="gyobi top"></span>
            <span class="silk-stitch-knot"></span>
            <span class="hashira-vertical-title">{book.title}</span>
            <span class="silk-stitch-knot"></span>
            <span class="silk-stitch-knot"></span>
            <span class="hashira-folio">{currentIndex + 1}/{spreads.length}</span>
            <span class="silk-stitch-knot"></span>
            <span class="gyobi bottom"></span>
          </div>

          <!-- RIGHT PAGE: THE TRUTH ("How It Actually Felt") -->
          <section class="washi-page right-leaf" aria-label="Right Page: The Truth">
            <div class="kyokaku-frame">
              <header class="folio-head">
                <div>
                  <span class="woodblock-kicker truth">THE TRUTH · HOW IT ACTUALLY FELT</span>
                  <div class="vitality-strokes">
                    <span>Energy <b>{currentEntry.energy_level ?? '—'}</b></span>
                    <span class="sep">·</span>
                    <span>Calm <b>{currentEntry.calm_level ?? '—'}</b></span>
                  </div>
                </div>
                <button type="button" class="stamp-action-btn" onclick={onNewSpread}>
                  ＋ New Folio
                </button>
              </header>

              <!-- Brush-stroke Emotion Blend Strip -->
              <div class="emotion-wash-bar" aria-label="Blended emotions">
                {#if currentEntry.emotions.length === 0}
                  <span class="quiet-note">Unmarked heart · pure quiet paper</span>
                {:else}
                  {#each currentEntry.emotions as emo (`${emo.kind}-${emo.label ?? ''}`)}
                    <div class="brush-emotion">
                      <div class="brush-emo-top">
                        <span>{formatEmotionLabel(emo.kind, emo.label)}</span>
                        <small>{emo.intensity}%</small>
                      </div>
                      <span class="brush-stroke-track">
                        <i style="width: {emo.intensity}%;"></i>
                      </span>
                    </div>
                  {/each}
                {/if}
              </div>

              <textarea
                class="washi-editor truth-editor"
                value={currentEntry.truth_narrative}
                placeholder="Now write how it *actually* felt beneath the surface..."
                aria-label="How it actually felt"
                oninput={(e) => patchCurrent({ truth_narrative: e.currentTarget.value })}
              ></textarea>

              <div class="somatic-block">
                <label class="somatic-line">
                  <span>Body</span>
                  <input
                    type="text"
                    value={currentEntry.body_feel}
                    placeholder="Tight shoulders, warm hands, quiet breath..."
                    oninput={(e) => patchCurrent({ body_feel: e.currentTarget.value })}
                  />
                </label>

                {#if currentEntry.tags.length > 0}
                  <div class="seal-tags">
                    {#each currentEntry.tags as tag (tag)}
                      <span>#{tag}</span>
                    {/each}
                  </div>
                {/if}
              </div>

              <footer class="folio-foot right-foot">
                <div class="bead-scrubber" aria-label="Folio beads">
                  {#each spreads as sp, idx (sp.entry.id)}
                    <button
                      type="button"
                      class={['folio-bead', idx === currentIndex && 'current']}
                      onclick={() => onSelectIndex(idx)}
                      title={`${sp.entry.entry_date} — ${sp.entry.title || 'Untitled'}`}
                      aria-label={`Jump to spread ${idx + 1}`}
                    ></button>
                  {/each}
                </div>

                <button
                  type="button"
                  class="peel-corner next"
                  disabled={!canGoNext}
                  onclick={() => triggerFlip('next')}
                  aria-label="Flip to next spread"
                  title={canGoNext ? 'Click or drag right edge to turn forward' : 'Latest folio'}
                >
                  Next Folio →
                </button>
              </footer>
            </div>

            <!-- Interactive drag-to-peel right margin zone -->
            {#if canGoNext}
              <div
                class="drag-peel-zone right"
                role="presentation"
                onpointerdown={(e) => startEdgeDrag('next', e)}
                onpointermove={moveEdgeDrag}
                onpointerup={endEdgeDrag}
                onpointercancel={endEdgeDrag}
                title="Drag left to peel page forward"
              ></div>
            {/if}
          </section>
        {:else if activeTab === 'index'}
          <section class="washi-page left-leaf" aria-label="Table of Contents">
            <div class="kyokaku-frame">
              <span class="woodblock-kicker">目次 · TABLE OF CONTENTS</span>
              <h2 class="woodblock-title">Chronicle of Folios</h2>
              <div class="toc-list">
                {#each spreads as item, idx (item.entry.id)}
                  <button
                    type="button"
                    class={['toc-entry', idx === currentIndex && 'active']}
                    onclick={() => {
                      onSelectIndex(idx);
                      activeTab = 'spread';
                    }}
                  >
                    <span class="toc-date">{item.entry.entry_date}</span>
                    <span class="toc-name">{item.entry.title || 'Untitled Folio'}</span>
                    {#if item.entry.is_bookmarked}
                      <span class="toc-shiori">栞</span>
                    {/if}
                  </button>
                {/each}
              </div>
              <button type="button" class="stamp-action-btn" onclick={onNewSpread}>
                ＋ Bind New Daily Folio
              </button>
            </div>
          </section>

          <div class="hashira-spine" aria-hidden="true">
            <span class="gyobi top"></span>
            <span class="silk-stitch-knot"></span>
            <span class="silk-stitch-knot"></span>
            <span class="gyobi bottom"></span>
          </div>

          <section class="washi-page right-leaf" aria-label="Silk Ribbon Bookmarks">
            <div class="kyokaku-frame">
              <span class="woodblock-kicker truth">栞 · SILK RIBBON BOOKMARKS</span>
              <h2 class="woodblock-title">Pinned Reflections</h2>
              {#if spreads.filter((s) => s.entry.is_bookmarked).length === 0}
                <p class="quiet-note">
                  Click the crimson silk ribbon at the center spine to pin any meaningful spread.
                </p>
              {:else}
                <div class="toc-list">
                  {#each spreads.filter((s) => s.entry.is_bookmarked) as pinned (pinned.entry.id)}
                    <button
                      type="button"
                      class="toc-entry"
                      onclick={() => jumpToEntry(pinned.entry.id)}
                    >
                      <span class="toc-date">{pinned.entry.entry_date}</span>
                      <span class="toc-name">{pinned.entry.title || 'Untitled Folio'}</span>
                      <span class="toc-shiori">栞</span>
                    </button>
                  {/each}
                </div>
              {/if}
            </div>
          </section>
        {:else if activeTab === 'search'}
          <section class="washi-page left-leaf" aria-label="Search Volume">
            <div class="kyokaku-frame">
              <span class="woodblock-kicker">探 · FTS5 FULL-TEXT SEARCH</span>
              <h2 class="woodblock-title">Search Ink &amp; Memory</h2>
              <form
                class="search-row"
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
                <button type="submit" class="stamp-action-btn">
                  {searching ? 'Searching...' : 'Search'}
                </button>
              </form>
              <p class="quiet-note">
                Runs locally against SQLite FTS5. Sealed flaps, burned pages, and future time
                capsules are strictly excluded.
              </p>
            </div>
          </section>

          <div class="hashira-spine" aria-hidden="true">
            <span class="gyobi top"></span>
            <span class="silk-stitch-knot"></span>
            <span class="silk-stitch-knot"></span>
            <span class="gyobi bottom"></span>
          </div>

          <section class="washi-page right-leaf" aria-label="Search Results">
            <div class="kyokaku-frame">
              <span class="woodblock-kicker truth">RESULTS</span>
              <h2 class="woodblock-title">
                {searchHits.length} {searchHits.length === 1 ? 'Match' : 'Matches'}
              </h2>
              <div class="toc-list">
                {#each searchHits as hit (hit.entry_id)}
                  <button
                    type="button"
                    class="toc-entry hit-card"
                    onclick={() => jumpToEntry(hit.entry_id)}
                  >
                    <div>
                      <span class="toc-date">{hit.entry_date}</span>
                      <strong class="hit-heading">{hit.title || 'Untitled Folio'}</strong>
                      <p class="hit-snip">{hit.snippet}</p>
                    </div>
                  </button>
                {/each}
              </div>
            </div>
          </section>
        {:else if activeTab === 'theme'}
          <section class="washi-page left-leaf" aria-label="Paper Themes">
            <div class="kyokaku-frame">
              <span class="woodblock-kicker">墨 · PAPER &amp; INK CRAFT</span>
              <h2 class="woodblock-title">Handmade Paper Palette</h2>
              <div class="theme-stack">
                {#each themeList as item (item.id)}
                  <button
                    type="button"
                    class={['theme-swatch', book.theme === item.id && 'selected']}
                    onclick={() => onChangeTheme(item.id)}
                  >
                    <span
                      class="swatch-tile"
                      style="background: {item.paperBase}; color: {item.inkPrimary}; border-color: {item.vermilion};"
                    >
                      {item.kanji}
                    </span>
                    <span class="swatch-copy">
                      <strong>{item.name}</strong>
                      <small>{item.tagline}</small>
                    </span>
                  </button>
                {/each}
              </div>
            </div>
          </section>

          <div class="hashira-spine" aria-hidden="true">
            <span class="gyobi top"></span>
            <span class="silk-stitch-knot"></span>
            <span class="silk-stitch-knot"></span>
            <span class="gyobi bottom"></span>
          </div>

          <section class="washi-page right-leaf" aria-label="Sumi-e ASCII Scene Gallery">
            <div class="kyokaku-frame">
              <span class="woodblock-kicker truth">山水 · GPU SUMI-E GALLERY</span>
              <h2 class="woodblock-title">High-Render Living Scenes</h2>
              <div class="sumi-painting-frame gallery-preview">
                <SumiAsciiCanvas
                  scene={activeScene}
                  theme={book.theme}
                  intensity={0.82}
                  densityScale={1.1}
                  ariaLabel="Interactive Sumi-e scene preview"
                />
              </div>
              <div class="scene-selector-grid">
                {#each sceneKeys as key (key)}
                  <button
                    type="button"
                    class={['scene-btn', activeScene === key && 'selected']}
                    onclick={() => (sceneOverride = key)}
                  >
                    <b>{SCENE_LABELS[key].kanji}</b>
                    <span>{SCENE_LABELS[key].name}</span>
                  </button>
                {/each}
              </div>
            </div>
          </section>
        {/if}

        <!-- 60fps Curved Cylindrical Page-Curl Physics Layer -->
        <PageCurlCanvas progress={curlProgress} direction={curlDirection} {palette} />
      </div>

      <!-- Multi-Sheet Stacked Paper Thickness (Right) -->
      <div class="deckle-stack right" aria-hidden="true"></div>

      <!-- Hand-Cut Washi Fore-Edge Bookmark Slips -->
      <nav class="washi-slips" aria-label="Book edge tabs">
        <button
          type="button"
          class={['washi-slip', activeTab === 'spread' && 'active']}
          onclick={() => (activeTab = 'spread')}
        >
          <b>頁</b>
          <span>Spread</span>
        </button>
        <button
          type="button"
          class={['washi-slip', activeTab === 'index' && 'active']}
          onclick={() => (activeTab = 'index')}
        >
          <b>目</b>
          <span>Index</span>
        </button>
        <button
          type="button"
          class={['washi-slip', activeTab === 'search' && 'active']}
          onclick={() => (activeTab = 'search')}
        >
          <b>探</b>
          <span>Search</span>
        </button>
        <button
          type="button"
          class={['washi-slip', activeTab === 'theme' && 'active']}
          onclick={() => (activeTab = 'theme')}
        >
          <b>墨</b>
          <span>Theme</span>
        </button>
        <button type="button" class="washi-slip shelf-slip" onclick={onOpenShelf}>
          <b>架</b>
          <span>Shelf</span>
        </button>
      </nav>
    </div>

    <!-- Sculpted Curved Bottom Page-Edge Arch Shadow -->
    <div class="curved-bottom-edge" aria-hidden="true">
      <div class="bottom-arch left"></div>
      <div class="bottom-arch-pinch"></div>
      <div class="bottom-arch right"></div>
    </div>
  </div>
</div>

<style>
  .open-desk {
    width: 100%;
    height: 100%;
    padding: 16px 70px 22px 20px;
    display: flex;
    align-items: stretch;
    justify-content: center;
  }

  .wahon-boards {
    position: relative;
    width: 100%;
    height: 100%;
    padding: 8px 13px 12px;
    background-color: var(--cover-base);
    background-image:
      var(--brocade-url),
      linear-gradient(160deg, var(--cover-base) 0%, var(--cover-accent) 100%);
    border-radius: 9px 12px 12px 9px;
    border: 1px solid var(--cover-border);
    box-shadow:
      0 34px 72px var(--shadow-color),
      inset 0 1px 0 rgba(255, 240, 215, 0.14);
    display: flex;
    flex-direction: column;
  }

  /* Whisper-quiet top board edge (hover-brightened, never feels like a square app chrome bar) */
  .board-top-rim {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0 6px 6px;
    color: rgba(244, 234, 216, 0.62);
    font-size: 0.72rem;
    letter-spacing: 0.06em;
    opacity: 0.72;
    transition: opacity 0.2s ease;
  }

  .wahon-boards:hover .board-top-rim {
    opacity: 1;
  }

  .rim-meta {
    font-style: italic;
  }

  .rim-win-group {
    display: flex;
    gap: 5px;
  }

  .rim-ink-btn {
    background: transparent;
    border: 1px solid rgba(230, 204, 158, 0.22);
    color: rgba(245, 236, 220, 0.85);
    font-family: var(--font-serif);
    font-size: 0.72rem;
    padding: 2px 8px;
    border-radius: 2px;
    cursor: pointer;
    transition: background 0.16s ease;
  }

  .rim-ink-btn:hover {
    background: rgba(181, 50, 42, 0.78);
  }

  .book-chassis {
    position: relative;
    flex: 1;
    min-height: 0;
    display: flex;
    align-items: stretch;
  }

  /* Hanging Crimson Silk Shiori Ribbon Bookmark */
  .shiori-ribbon {
    position: absolute;
    top: -10px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 16;
    width: 28px;
    height: 46px;
    border: none;
    background: linear-gradient(180deg, #871f18 0%, #bf352c 70%, #9b261f 100%);
    color: #fbf3e4;
    clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%);
    box-shadow: 0 8px 16px rgba(0, 0, 0, 0.45);
    cursor: pointer;
    padding-top: 8px;
    display: flex;
    justify-content: center;
    align-items: flex-start;
    transition: height 0.24s cubic-bezier(0.22, 0.84, 0.28, 1);
  }

  .shiori-ribbon::after {
    content: '';
    position: absolute;
    top: 0;
    bottom: 6px;
    left: 3px;
    right: 3px;
    border-left: 1px solid rgba(242, 206, 138, 0.4);
    border-right: 1px solid rgba(242, 206, 138, 0.4);
    pointer-events: none;
  }

  .shiori-ribbon.pinned {
    height: 62px;
  }

  /* Sculpted Multi-Page Stacked Paper Edges */
  .deckle-stack {
    width: 14px;
    background: repeating-linear-gradient(
      90deg,
      var(--page-stack) 0px,
      var(--paper-base) 1.5px,
      var(--paper-edge) 3px
    );
    border-top: 1px solid rgba(0, 0, 0, 0.2);
    border-bottom: 1px solid rgba(0, 0, 0, 0.24);
  }

  .deckle-stack.left {
    border-radius: 5px 0 0 5px;
    box-shadow: inset -4px 0 7px rgba(0, 0, 0, 0.26);
  }

  .deckle-stack.right {
    border-radius: 0 5px 5px 0;
    box-shadow: inset 4px 0 7px rgba(0, 0, 0, 0.26);
  }

  /* Sculpted Curved Open Two-Page Washi Spread */
  .curved-spread {
    position: relative;
    flex: 1;
    min-width: 0;
    display: grid;
    grid-template-columns: 1fr 28px 1fr;
    background-color: var(--paper-base);
    color: var(--ink-primary);
    box-shadow:
      0 2px 12px rgba(0, 0, 0, 0.35),
      inset 0 0 0 1px rgba(0, 0, 0, 0.14);
    overflow: hidden;
  }

  /* Real 3D Cylindrical Page Illumination + Kozo-Bark Washi Grain */
  .washi-page {
    position: relative;
    padding: 15px 18px 15px;
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
    background-color: var(--paper-base);
    background-image: var(--washi-url);
    background-size: 256px 256px;
  }

  .left-leaf::before,
  .right-leaf::before {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 1;
  }

  /* Cylindrical convex curvature highlight + deep spine fold valley shadow */
  .left-leaf::before {
    background: linear-gradient(
      90deg,
      rgba(0, 0, 0, 0.08) 0%,
      rgba(255, 250, 238, 0.09) 24%,
      rgba(255, 252, 242, 0.12) 56%,
      rgba(0, 0, 0, 0.04) 84%,
      var(--paper-gutter) 100%
    );
  }

  .right-leaf::before {
    background: linear-gradient(
      90deg,
      var(--paper-gutter) 0%,
      rgba(0, 0, 0, 0.05) 16%,
      rgba(255, 252, 242, 0.12) 44%,
      rgba(255, 250, 238, 0.08) 76%,
      rgba(0, 0, 0, 0.09) 100%
    );
  }

  /* Authentic Edo Woodblock Page Frame (Kyokaku: outer thick brush + inner fine hairline) */
  .kyokaku-frame {
    position: relative;
    z-index: 2;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 14px 18px 12px;
    border: 1.5px solid var(--ink-muted);
    outline: 1px solid var(--paper-rule);
    outline-offset: -4px;
  }

  /* Center Hashira (Woodblock Spine Column + Braided Silk Binding Knots) */
  .hashira-spine {
    position: relative;
    z-index: 3;
    background: linear-gradient(
      90deg,
      rgba(0, 0, 0, 0.18) 0%,
      var(--paper-gutter) 44%,
      rgba(0, 0, 0, 0.42) 50%,
      var(--paper-gutter) 56%,
      rgba(0, 0, 0, 0.14) 100%
    );
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    padding: 16px 0;
  }

  .gyobi {
    width: 14px;
    height: 10px;
    background: var(--ink-muted);
    opacity: 0.48;
  }

  .gyobi.top {
    clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 55%, 0 100%);
  }

  .gyobi.bottom {
    clip-path: polygon(0 100%, 100% 100%, 100% 0, 50% 45%, 0 0);
  }

  .silk-stitch-knot {
    width: 14px;
    height: 3.5px;
    border-radius: 2px;
    background: linear-gradient(180deg, #f6e3ba, var(--cover-stitch), #6e4e22);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.65);
  }

  .hashira-vertical-title {
    writing-mode: vertical-rl;
    font-size: 0.64rem;
    letter-spacing: 0.16em;
    color: var(--ink-muted);
    opacity: 0.72;
    max-height: 180px;
    overflow: hidden;
  }

  .hashira-folio {
    font-family: var(--font-mono);
    font-size: 0.6rem;
    color: var(--ink-muted);
    opacity: 0.7;
  }

  .folio-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 10px;
    border-bottom: 1px solid var(--paper-rule);
    padding-bottom: 8px;
  }

  .woodblock-kicker {
    display: block;
    font-family: var(--font-mono);
    font-size: 0.6rem;
    letter-spacing: 0.2em;
    color: var(--ink-muted);
    margin-bottom: 3px;
  }

  .woodblock-kicker.truth {
    color: var(--vermilion);
  }

  .date-block time {
    font-size: 1.04rem;
    font-weight: 700;
    letter-spacing: 0.05em;
  }

  /* High-Render 60fps WebGL2 Sumi-e ASCII Woodblock Painting */
  .sumi-painting-frame {
    position: relative;
    height: 196px;
    border: 1px solid var(--ink-muted);
    outline: 1px solid var(--paper-rule);
    outline-offset: 2px;
    background: var(--paper-base);
    overflow: hidden;
    flex-shrink: 0;
  }

  .sumi-painting-frame.gallery-preview {
    height: 245px;
  }

  .painting-cartouche {
    position: absolute;
    right: 6px;
    bottom: 5px;
    font-family: var(--font-mono);
    font-size: 0.6rem;
    letter-spacing: 0.08em;
    padding: 2px 7px;
    background: var(--paper-base);
    color: var(--ink-muted);
    border: 1px solid var(--paper-rule);
    opacity: 0.88;
  }

  .brush-title-input {
    width: 100%;
    background: transparent;
    border: none;
    border-bottom: 1px solid var(--paper-rule);
    padding: 2px 0 6px;
    color: var(--ink-primary);
    font-family: var(--font-serif);
    font-size: 1.24rem;
    font-weight: 700;
    outline: none;
    user-select: text;
  }

  .washi-editor {
    flex: 1;
    width: 100%;
    min-height: 100px;
    resize: none;
    border: none;
    outline: none;
    background: repeating-linear-gradient(
      180deg,
      transparent 0px,
      transparent 28px,
      var(--paper-rule) 29px
    );
    color: var(--ink-primary);
    font-family: var(--font-serif);
    font-size: 0.96rem;
    line-height: 29px;
    padding: 1px 2px;
    user-select: text;
  }

  .vitality-strokes {
    display: flex;
    align-items: center;
    gap: 8px;
    font-family: var(--font-mono);
    font-size: 0.7rem;
    color: var(--ink-muted);
  }

  .vitality-strokes b {
    color: var(--ink-primary);
  }

  .sep {
    opacity: 0.4;
  }

  .stamp-action-btn {
    background: transparent;
    border: 1px solid var(--vermilion);
    color: var(--vermilion);
    font-family: var(--font-serif);
    font-size: 0.76rem;
    letter-spacing: 0.04em;
    padding: 4px 10px;
    border-radius: 2px;
    cursor: pointer;
    transition: background 0.16s ease, color 0.16s ease;
  }

  .stamp-action-btn:hover {
    background: var(--vermilion);
    color: #fdf6ea;
  }

  /* Hand-inked Brush Emotion Blend Strip (replaces rounded web pills) */
  .emotion-wash-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
    padding: 4px 0 6px;
    border-bottom: 1px dashed var(--paper-rule);
  }

  .brush-emotion {
    min-width: 112px;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .brush-emo-top {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    font-size: 0.75rem;
  }

  .brush-emo-top small {
    font-family: var(--font-mono);
    font-size: 0.64rem;
    color: var(--ink-muted);
  }

  .brush-stroke-track {
    height: 3px;
    background: var(--paper-rule);
    overflow: hidden;
  }

  .brush-stroke-track i {
    display: block;
    height: 100%;
    background: linear-gradient(90deg, var(--vermilion), var(--ember-gold));
  }

  .quiet-note {
    margin: 0;
    font-size: 0.78rem;
    color: var(--ink-muted);
    font-style: italic;
    line-height: 1.5;
  }

  .somatic-block {
    display: flex;
    flex-direction: column;
    gap: 6px;
    border-top: 1px solid var(--paper-rule);
    padding-top: 7px;
  }

  .somatic-line {
    display: flex;
    align-items: center;
    gap: 10px;
    font-family: var(--font-mono);
    font-size: 0.68rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--ink-muted);
  }

  .somatic-line input {
    flex: 1;
    background: transparent;
    border: none;
    border-bottom: 1px dashed var(--paper-rule);
    color: var(--ink-primary);
    font-family: var(--font-serif);
    font-size: 0.84rem;
    padding: 2px 0;
    outline: none;
    user-select: text;
  }

  .seal-tags {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    font-family: var(--font-mono);
    font-size: 0.68rem;
    color: var(--ink-muted);
  }

  .folio-foot {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-top: 6px;
    border-top: 1px solid var(--paper-rule);
  }

  .folio-num {
    font-size: 0.76rem;
    color: var(--ink-muted);
    letter-spacing: 0.1em;
  }

  .peel-corner {
    background: transparent;
    border: none;
    color: var(--ink-muted);
    font-family: var(--font-serif);
    font-size: 0.76rem;
    letter-spacing: 0.05em;
    padding: 3px 6px;
    cursor: pointer;
    transition: color 0.16s ease, transform 0.16s ease;
  }

  .peel-corner:hover:not(:disabled) {
    color: var(--vermilion);
    transform: translateY(-1px);
  }

  .peel-corner:disabled {
    opacity: 0.3;
    cursor: default;
  }

  /* Ink Bead Folio Progress Strip (replaces ugly HTML range slider) */
  .bead-scrubber {
    display: flex;
    align-items: center;
    gap: 7px;
  }

  .folio-bead {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    padding: 0;
    border: 1px solid var(--ink-muted);
    background: transparent;
    cursor: pointer;
    transition: transform 0.16s ease, background 0.16s ease;
  }

  .folio-bead.current {
    background: var(--vermilion);
    border-color: var(--vermilion);
    transform: scale(1.25);
  }

  /* Interactive Pointer-Drag Page-Curl Margins */
  .drag-peel-zone {
    position: absolute;
    top: 24px;
    bottom: 24px;
    width: 24px;
    z-index: 12;
    cursor: grab;
  }

  .drag-peel-zone:active {
    cursor: grabbing;
  }

  .drag-peel-zone.left {
    left: 0;
  }

  .drag-peel-zone.right {
    right: 0;
  }

  /* Hand-Cut Washi Fore-Edge Bookmark Slips */
  .washi-slips {
    position: absolute;
    right: -58px;
    top: 24px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    z-index: 8;
  }

  .washi-slip {
    width: 56px;
    padding: 7px 4px;
    background: linear-gradient(90deg, var(--paper-edge), var(--paper-base));
    border: 1px solid rgba(40, 28, 18, 0.28);
    border-left: none;
    border-radius: 0 4px 5px 0;
    color: var(--ink-muted);
    cursor: pointer;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1px;
    box-shadow: 5px 4px 12px rgba(0, 0, 0, 0.32);
    transition: transform 0.18s ease, color 0.16s ease;
  }

  .washi-slip b {
    font-size: 0.94rem;
  }

  .washi-slip span {
    font-family: var(--font-mono);
    font-size: 0.55rem;
    letter-spacing: 0.04em;
  }

  .washi-slip.active {
    color: var(--vermilion);
    transform: translateX(5px);
    box-shadow: 7px 5px 14px rgba(0, 0, 0, 0.38);
  }

  .washi-slip.shelf-slip {
    margin-top: 14px;
    background: linear-gradient(90deg, #91241d, #b5322a);
    color: #fbf2e3;
  }

  /* Curved 3D Bottom Page-Edge Arch (visualizes sculpted book thickness) */
  .curved-bottom-edge {
    height: 9px;
    display: grid;
    grid-template-columns: 1fr 28px 1fr;
    padding: 0 14px;
  }

  .bottom-arch {
    background: repeating-linear-gradient(
      180deg,
      var(--paper-edge) 0px,
      var(--page-stack) 2px,
      rgba(0, 0, 0, 0.25) 4px
    );
    box-shadow: 0 4px 10px rgba(0, 0, 0, 0.45);
  }

  .bottom-arch.left {
    border-radius: 0 0 45% 4px / 0 0 6px 2px;
  }

  .bottom-arch.right {
    border-radius: 0 0 4px 45% / 0 0 2px 6px;
  }

  .bottom-arch-pinch {
    background: linear-gradient(180deg, rgba(0, 0, 0, 0.52), rgba(0, 0, 0, 0.15));
    border-radius: 0 0 50% 50%;
  }

  /* Secondary Book Spreads (Index, Search, Craft/Theme) */
  .woodblock-title {
    margin: 0;
    font-size: 1.18rem;
    font-weight: 700;
    border-bottom: 1px solid var(--paper-rule);
    padding-bottom: 8px;
  }

  .toc-list {
    flex: 1;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .toc-entry {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    text-align: left;
    padding: 9px 11px;
    background: transparent;
    border: 1px solid var(--paper-rule);
    color: var(--ink-primary);
    font-family: var(--font-serif);
    cursor: pointer;
    transition: border-color 0.16s ease;
  }

  .toc-entry.active,
  .toc-entry:hover {
    border-color: var(--vermilion);
  }

  .toc-date {
    font-family: var(--font-mono);
    font-size: 0.7rem;
    color: var(--ink-muted);
    flex-shrink: 0;
  }

  .toc-name {
    flex: 1;
    font-size: 0.9rem;
  }

  .toc-shiori {
    color: var(--vermilion);
    font-weight: 700;
  }

  .search-row {
    display: flex;
    gap: 8px;
  }

  .search-row input {
    flex: 1;
    padding: 7px 10px;
    border: 1px solid var(--paper-rule);
    background: transparent;
    color: var(--ink-primary);
    font-family: var(--font-serif);
    user-select: text;
  }

  .hit-heading {
    display: block;
    margin-top: 2px;
    font-size: 0.9rem;
  }

  .hit-snip {
    margin: 3px 0 0;
    font-size: 0.78rem;
    color: var(--ink-muted);
  }

  .theme-stack {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .theme-swatch {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 9px 11px;
    border: 1px solid var(--paper-rule);
    background: transparent;
    color: var(--ink-primary);
    text-align: left;
    cursor: pointer;
  }

  .theme-swatch.selected {
    border-color: var(--vermilion);
    box-shadow: inset 0 0 0 1px var(--vermilion);
  }

  .swatch-tile {
    width: 42px;
    height: 42px;
    border: 1.5px solid;
    display: grid;
    place-items: center;
    font-weight: 700;
    flex-shrink: 0;
  }

  .swatch-copy {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .swatch-copy small {
    font-size: 0.72rem;
    color: var(--ink-muted);
  }

  .scene-selector-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .scene-btn {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 7px 10px;
    border: 1px solid var(--paper-rule);
    background: transparent;
    color: var(--ink-primary);
    font-family: var(--font-serif);
    font-size: 0.8rem;
    cursor: pointer;
  }

  .scene-btn.selected {
    border-color: var(--vermilion);
    color: var(--vermilion);
  }
</style>
