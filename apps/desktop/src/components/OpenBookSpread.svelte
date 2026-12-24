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
  import {
    BOOK_THEMES,
    COVER_FABRICS,
    SCENE_LABELS,
    themeCssVars,
  } from '../lib/themes';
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
  let flipDirection = $state<'next' | 'prev' | null>(null);
  let sceneOverride = $state<SumiSceneKind | null>(null);
  let searchQuery = $state('');
  let searchHits = $state<SearchHit[]>([]);
  let searching = $state(false);
  let flipTimer: ReturnType<typeof setTimeout> | null = null;

  const palette = $derived(BOOK_THEMES[book.theme]);
  const fabric = $derived(COVER_FABRICS[book.cover_fabric]);
  const currentBundle = $derived(spreads[currentIndex] ?? null);
  const currentEntry = $derived(currentBundle?.entry ?? null);
  const activeScene = $derived<SumiSceneKind>(
    sceneOverride ?? currentBundle?.emotion_summary.scene ?? 'mist_mountains',
  );
  const sceneIntensity = $derived(currentBundle?.emotion_summary.scene_intensity ?? 0.65);

  const canGoPrev = $derived(currentIndex > 0);
  const canGoNext = $derived(currentIndex < spreads.length - 1);

  const themeList = Object.values(BOOK_THEMES);
  const sceneKeys = Object.keys(SCENE_LABELS) as SumiSceneKind[];

  function triggerFlip(direction: 'next' | 'prev') {
    if (flipDirection) return;
    if (direction === 'next' && !canGoNext) return;
    if (direction === 'prev' && !canGoPrev) return;

    flipDirection = direction;
    const targetIdx = direction === 'next' ? currentIndex + 1 : currentIndex - 1;
    flipTimer = setTimeout(() => {
      onSelectIndex(targetIdx);
      sceneOverride = null;
      flipDirection = null;
      flipTimer = null;
    }, 340);
  }

  function patchCurrent(patch: Partial<SpreadEntry>) {
    if (!currentEntry) return;
    onUpdateEntry({
      ...currentEntry,
      ...patch,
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

  onDestroy(() => {
    if (flipTimer !== null) {
      clearTimeout(flipTimer);
    }
  });
</script>

<svelte:window onkeydown={handleKeydown} />

<div
  class="open-stage"
  style="{themeCssVars(palette)}; --cover-base: {fabric.base}; --cover-stitch: {fabric.stitch};"
>
  <div class="book-hardcover">
    <!-- Subtle top drag & brass window bar embedded along the upper binding board -->
    <div class="top-binding-bar" data-tauri-drag-region>
      <div class="bar-left">
        <button type="button" class="bar-link" onclick={onCloseCover} title="Close cover">
          ← Close Cover
        </button>
        <span class="bar-divider">·</span>
        <span class="book-running-title">{book.title}</span>
      </div>

      <div class="bar-right">
        <span class="save-pill" data-state={saveStatus}>
          {#if saveStatus === 'saving'}
            Inking...
          {:else if saveStatus === 'dirty'}
            Unsaved ink
          {:else}
            Inked · Saved
          {/if}
        </span>
        <button type="button" class="win-btn" onclick={onMinimize} aria-label="Minimize window">
          ─
        </button>
        <button type="button" class="win-btn" onclick={onCloseWindow} aria-label="Close window">
          ×
        </button>
      </div>
    </div>

    <!-- Physical Open Book Body (Stacked Pages + Left/Right Washi Leaves + Spine) -->
    <div class="spread-chassis">
      <!-- Hanging Crimson Silk Ribbon Bookmark -->
      {#if currentEntry}
        <button
          type="button"
          class={['silk-ribbon', currentEntry.is_bookmarked && 'pinned']}
          onclick={() => onToggleBookmark(currentEntry.id, !currentEntry.is_bookmarked)}
          title={currentEntry.is_bookmarked ? 'Remove silk ribbon bookmark' : 'Pin silk ribbon bookmark'}
          aria-label="Toggle ribbon bookmark"
        >
          <span class="ribbon-glyph">{currentEntry.is_bookmarked ? '栞' : '·'}</span>
        </button>
      {/if}

      <!-- Left Page Stack Edge -->
      <div class="page-stack left" aria-hidden="true"></div>

      <!-- Main Two-Page Open Spread -->
      <div class="two-page-spread">
        {#if activeTab === 'spread' && currentEntry}
          <!-- LEFT PAGE: THE DAY ("What Happened") -->
          <section class="page page-left" aria-label="Left Page: The Day">
            <header class="page-header">
              <div>
                <span class="page-kicker">THE DAY · WHAT HAPPENED</span>
                <div class="date-line">
                  <time>{currentEntry.entry_date}</time>
                  <span class="spread-counter">
                    Spread {currentIndex + 1} / {spreads.length}
                  </span>
                </div>
              </div>

              <div class="hanko-box" title={currentEntry.hanko_stamp?.caption ?? 'Volume Seal'}>
                <span>{currentEntry.hanko_stamp?.glyph ?? book.seal_inscription}</span>
              </div>
            </header>

            <!-- Living GPU Sumi-e ASCII Atmosphere Banner -->
            <div class="ascii-scene-panel">
              <SumiAsciiCanvas
                scene={activeScene}
                theme={book.theme}
                cols={48}
                rows={9}
                intensity={sceneIntensity}
                fps={10}
                ariaLabel={`Sumi-e ${SCENE_LABELS[activeScene].name} ASCII scene`}
              />
              <div class="scene-caption">
                <span>{SCENE_LABELS[activeScene].kanji} · {SCENE_LABELS[activeScene].name}</span>
              </div>
            </div>

            <input
              type="text"
              class="spread-title-input"
              value={currentEntry.title}
              placeholder="Title this day..."
              aria-label="Spread title"
              oninput={(e) => patchCurrent({ title: e.currentTarget.value })}
            />

            <textarea
              class="ink-textarea"
              value={currentEntry.day_narrative}
              placeholder="Write what happened today — moments, sights, conversations..."
              aria-label="What happened today"
              oninput={(e) => patchCurrent({ day_narrative: e.currentTarget.value })}
            ></textarea>

            <!-- Bottom-left peel corner for flipping backward -->
            <button
              type="button"
              class="page-corner prev"
              disabled={!canGoPrev}
              onclick={() => triggerFlip('prev')}
              aria-label="Flip to previous spread"
              title={canGoPrev ? 'Flip to previous spread (Left Arrow)' : 'First spread'}
            >
              <span>← Prev</span>
            </button>
          </section>

          <!-- CENTER SILK-STITCHED SPINE GUTTER -->
          <div class="center-gutter" aria-hidden="true">
            <span class="thread-knot"></span>
            <span class="thread-knot"></span>
            <span class="thread-knot"></span>
            <span class="thread-knot"></span>
          </div>

          <!-- RIGHT PAGE: THE TRUTH ("How It Actually Felt") -->
          <section class="page page-right" aria-label="Right Page: The Truth">
            <header class="page-header">
              <div>
                <span class="page-kicker truth">THE TRUTH · HOW IT ACTUALLY FELT</span>
                <div class="meter-row">
                  <span class="meter-chip">
                    Energy <strong>{currentEntry.energy_level ?? '—'}</strong>
                  </span>
                  <span class="meter-chip">
                    Calm <strong>{currentEntry.calm_level ?? '—'}</strong>
                  </span>
                </div>
              </div>

              <button type="button" class="new-spread-btn" onclick={onNewSpread}>
                + New Spread
              </button>
            </header>

            <!-- Emotion Blend Strip -->
            <div class="emotion-strip" aria-label="Blended emotions">
              {#if currentEntry.emotions.length === 0}
                <span class="emotion-empty">Quiet blank slate · Milestone 3 adds live Emotion Blender</span>
              {:else}
                {#each currentEntry.emotions as emo (`${emo.kind}-${emo.label ?? ''}`)}
                  <span class="emotion-pill">
                    <span>{formatEmotionLabel(emo.kind, emo.label)}</span>
                    <span class="emo-bar">
                      <i style="width: {emo.intensity}%;"></i>
                    </span>
                    <small>{emo.intensity}%</small>
                  </span>
                {/each}
              {/if}
            </div>

            <textarea
              class="ink-textarea truth-area"
              value={currentEntry.truth_narrative}
              placeholder="Now write how it *actually* felt beneath the surface..."
              aria-label="How it actually felt"
              oninput={(e) => patchCurrent({ truth_narrative: e.currentTarget.value })}
            ></textarea>

            <div class="somatic-footer">
              <label class="body-feel-field">
                <span>Body Feel</span>
                <input
                  type="text"
                  value={currentEntry.body_feel}
                  placeholder="Tight shoulders, warm hands, steady breath..."
                  oninput={(e) => patchCurrent({ body_feel: e.currentTarget.value })}
                />
              </label>

              {#if currentEntry.tags.length > 0}
                <div class="tag-strip">
                  {#each currentEntry.tags as tag (tag)}
                    <span class="ink-tag">#{tag}</span>
                  {/each}
                </div>
              {/if}
            </div>

            <!-- Bottom-right peel corner for flipping forward -->
            <button
              type="button"
              class="page-corner next"
              disabled={!canGoNext}
              onclick={() => triggerFlip('next')}
              aria-label="Flip to next spread"
              title={canGoNext ? 'Flip to next spread (Right Arrow)' : 'Latest spread'}
            >
              <span>Next →</span>
            </button>
          </section>
        {:else if activeTab === 'index'}
          <section class="page page-left" aria-label="Table of Contents">
            <span class="page-kicker">INDEX · TABLE OF CONTENTS</span>
            <h2 class="panel-heading">Chronicle of Spreads</h2>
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
                  <span class="idx-date">{item.entry.entry_date}</span>
                  <span class="idx-title">{item.entry.title || 'Untitled Spread'}</span>
                  {#if item.entry.is_bookmarked}
                    <span class="idx-mark">栞</span>
                  {/if}
                </button>
              {/each}
            </div>
            <button type="button" class="action-ink-btn" onclick={onNewSpread}>
              + Bind New Daily Spread
            </button>
          </section>

          <div class="center-gutter" aria-hidden="true"></div>

          <section class="page page-right" aria-label="Silk Ribbon Bookmarks">
            <span class="page-kicker truth">SHIORI · RIBBON BOOKMARKS</span>
            <h2 class="panel-heading">Pinned Reflections</h2>
            {#if spreads.filter((s) => s.entry.is_bookmarked).length === 0}
              <p class="muted-note">
                Click the crimson silk ribbon at the top spine of any spread to bookmark it here.
              </p>
            {:else}
              <div class="index-list">
                {#each spreads.filter((s) => s.entry.is_bookmarked) as pinned (pinned.entry.id)}
                  <button
                    type="button"
                    class="index-row"
                    onclick={() => jumpToEntry(pinned.entry.id)}
                  >
                    <span class="idx-date">{pinned.entry.entry_date}</span>
                    <span class="idx-title">{pinned.entry.title || 'Untitled Spread'}</span>
                    <span class="idx-mark">栞</span>
                  </button>
                {/each}
              </div>
            {/if}
          </section>
        {:else if activeTab === 'search'}
          <section class="page page-left" aria-label="Search Volume">
            <span class="page-kicker">FTS5 · FULL-TEXT INK SEARCH</span>
            <h2 class="panel-heading">Search This Volume</h2>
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
                placeholder="Search moments, feelings, or tags..."
                aria-label="Search journal entries"
              />
              <button type="submit" class="action-ink-btn">
                {searching ? 'Searching...' : 'Search'}
              </button>
            </form>
            <p class="muted-note">
              Powered by local SQLite FTS5. Sealed flaps, burned pages, and locked time capsules
              never appear in search.
            </p>
          </section>

          <div class="center-gutter" aria-hidden="true"></div>

          <section class="page page-right" aria-label="Search Results">
            <span class="page-kicker truth">MATCHING SPREADS</span>
            <h2 class="panel-heading">{searchHits.length} {searchHits.length === 1 ? 'Match' : 'Matches'}</h2>
            <div class="index-list">
              {#each searchHits as hit (hit.entry_id)}
                <button
                  type="button"
                  class="index-row hit-row"
                  onclick={() => jumpToEntry(hit.entry_id)}
                >
                  <div>
                    <span class="idx-date">{hit.entry_date}</span>
                    <strong class="hit-title">{hit.title || 'Untitled Spread'}</strong>
                    <p class="hit-snippet">{hit.snippet}</p>
                  </div>
                </button>
              {/each}
            </div>
          </section>
        {:else if activeTab === 'theme'}
          <section class="page page-left" aria-label="Paper Themes">
            <span class="page-kicker">CRAFT · PAPER &amp; INK PALETTE</span>
            <h2 class="panel-heading">Choose Paper Theme</h2>
            <div class="theme-grid">
              {#each themeList as item (item.id)}
                <button
                  type="button"
                  class={['theme-card', book.theme === item.id && 'selected']}
                  onclick={() => onChangeTheme(item.id)}
                >
                  <span
                    class="theme-preview"
                    style="background: {item.paperBase}; color: {item.inkPrimary}; border-color: {item.vermilion};"
                  >
                    {item.kanji}
                  </span>
                  <span class="theme-meta">
                    <strong>{item.name}</strong>
                    <small>{item.tagline}</small>
                  </span>
                </button>
              {/each}
            </div>
          </section>

          <div class="center-gutter" aria-hidden="true"></div>

          <section class="page page-right" aria-label="Sumi-e ASCII Scene Gallery">
            <span class="page-kicker truth">SUMI-E · LIVING ASCII SCENES</span>
            <h2 class="panel-heading">Preview Atmosphere</h2>
            <div class="ascii-scene-panel large">
              <SumiAsciiCanvas
                scene={activeScene}
                theme={book.theme}
                cols={48}
                rows={11}
                intensity={0.8}
                fps={10}
                ariaLabel="Interactive Sumi-e scene preview"
              />
            </div>
            <div class="scene-chip-grid">
              {#each sceneKeys as key (key)}
                <button
                  type="button"
                  class={['scene-chip', activeScene === key && 'selected']}
                  onclick={() => (sceneOverride = key)}
                >
                  {SCENE_LABELS[key].kanji} {SCENE_LABELS[key].name}
                </button>
              {/each}
            </div>
          </section>
        {/if}

        <!-- 3D Page-Curl Flipping Leaf Overlay -->
        {#if flipDirection}
          <div
            class={[
              'flip-leaf',
              flipDirection === 'next' && 'flip-next',
              flipDirection === 'prev' && 'flip-prev',
            ]}
            aria-hidden="true"
          >
            <div class="flip-leaf-sheen"></div>
          </div>
        {/if}
      </div>

      <!-- Right Page Stack Edge -->
      <div class="page-stack right" aria-hidden="true"></div>

      <!-- Staggered Physical Rice-Paper Edge Tabs (Zero Generic Sidebars!) -->
      <nav class="edge-tabs" aria-label="Book edge tabs">
        <button
          type="button"
          class={['edge-tab', activeTab === 'spread' && 'active']}
          onclick={() => (activeTab = 'spread')}
        >
          <span>頁</span>
          <small>Spread</small>
        </button>
        <button
          type="button"
          class={['edge-tab', activeTab === 'index' && 'active']}
          onclick={() => (activeTab = 'index')}
        >
          <span>目</span>
          <small>Index</small>
        </button>
        <button
          type="button"
          class={['edge-tab', activeTab === 'search' && 'active']}
          onclick={() => (activeTab = 'search')}
        >
          <span>探</span>
          <small>Search</small>
        </button>
        <button
          type="button"
          class={['edge-tab', activeTab === 'theme' && 'active']}
          onclick={() => (activeTab = 'theme')}
        >
          <span>墨</span>
          <small>Theme</small>
        </button>
        <button type="button" class="edge-tab shelf-tab" onclick={onOpenShelf}>
          <span>架</span>
          <small>Shelf</small>
        </button>
      </nav>
    </div>

    <!-- Bottom Rapid-Flip Page Scrubber -->
    {#if spreads.length > 1 && activeTab === 'spread'}
      <div class="rapid-scrubber" aria-label="Rapid page flip scrubber">
        <span class="scrub-label">{spreads[0]?.entry.entry_date}</span>
        <input
          type="range"
          min="0"
          max={spreads.length - 1}
          value={currentIndex}
          oninput={(e) => onSelectIndex(Number(e.currentTarget.value))}
          aria-label="Scrub through book spreads"
        />
        <span class="scrub-label">{spreads[spreads.length - 1]?.entry.entry_date}</span>
      </div>
    {/if}
  </div>
</div>

<style>
  .open-stage {
    width: 100%;
    height: 100%;
    padding: 16px 68px 16px 18px;
    display: flex;
    align-items: stretch;
    justify-content: center;
  }

  .book-hardcover {
    position: relative;
    width: 100%;
    height: 100%;
    padding: 10px 14px 12px;
    background: linear-gradient(160deg, var(--cover-base) 0%, var(--board-bg) 100%);
    border-radius: 10px 14px 14px 10px;
    border: 1px solid rgba(198, 159, 89, 0.34);
    box-shadow: 0 28px 64px var(--shadow-color);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .top-binding-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 2px 6px;
    color: rgba(245, 237, 224, 0.84);
    font-size: 0.78rem;
  }

  .bar-left,
  .bar-right {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .bar-link {
    background: none;
    border: none;
    color: rgba(245, 237, 224, 0.82);
    font-family: var(--font-serif);
    font-size: 0.78rem;
    cursor: pointer;
    padding: 2px 6px;
    border-radius: 3px;
  }

  .bar-link:hover {
    background: rgba(255, 255, 255, 0.1);
  }

  .bar-divider {
    opacity: 0.4;
  }

  .book-running-title {
    letter-spacing: 0.06em;
    font-weight: 600;
  }

  .save-pill {
    font-family: var(--font-mono);
    font-size: 0.68rem;
    padding: 2px 8px;
    border-radius: 99px;
    background: rgba(255, 255, 255, 0.08);
    color: rgba(245, 237, 224, 0.75);
  }

  .win-btn {
    width: 24px;
    height: 22px;
    border-radius: 3px;
    border: 1px solid rgba(255, 255, 255, 0.16);
    background: rgba(0, 0, 0, 0.22);
    color: rgba(245, 237, 224, 0.82);
    cursor: pointer;
    display: grid;
    place-items: center;
    line-height: 1;
  }

  .win-btn:hover {
    background: rgba(181, 50, 42, 0.8);
  }

  .spread-chassis {
    position: relative;
    flex: 1;
    min-height: 0;
    display: flex;
    align-items: stretch;
  }

  .silk-ribbon {
    position: absolute;
    top: -6px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 12;
    width: 28px;
    height: 44px;
    border: none;
    background: linear-gradient(180deg, #9d2820, #c4392f);
    color: #fdf6e9;
    clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%);
    cursor: pointer;
    box-shadow: 0 6px 12px rgba(0, 0, 0, 0.35);
    transition: height 0.22s ease, filter 0.2s ease;
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding-top: 6px;
  }

  .silk-ribbon.pinned {
    height: 58px;
    filter: brightness(1.08);
  }

  .ribbon-glyph {
    font-size: 0.78rem;
    font-weight: 700;
  }

  .page-stack {
    width: 10px;
    background: repeating-linear-gradient(
      90deg,
      var(--page-stack) 0px,
      var(--paper-base) 2px,
      var(--paper-edge) 3px
    );
    border-top: 1px solid rgba(0, 0, 0, 0.15);
    border-bottom: 1px solid rgba(0, 0, 0, 0.2);
  }

  .page-stack.left {
    border-radius: 4px 0 0 4px;
    box-shadow: inset -2px 0 4px rgba(0, 0, 0, 0.18);
  }

  .page-stack.right {
    border-radius: 0 4px 4px 0;
    box-shadow: inset 2px 0 4px rgba(0, 0, 0, 0.18);
  }

  .two-page-spread {
    position: relative;
    flex: 1;
    min-width: 0;
    display: grid;
    grid-template-columns: 1fr 20px 1fr;
    background: var(--paper-base);
    color: var(--ink-primary);
    box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.12);
    overflow: hidden;
    perspective: 2200px;
  }

  .page {
    position: relative;
    padding: 24px 28px 46px;
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-height: 0;
    overflow: hidden;
    background-image:
      radial-gradient(rgba(120, 95, 65, 0.05) 1px, transparent 0),
      linear-gradient(180deg, transparent 0%, rgba(0, 0, 0, 0.025) 100%);
    background-size: 18px 18px, 100% 100%;
  }

  .page-left {
    box-shadow: inset -18px 0 28px -14px var(--paper-gutter);
  }

  .page-right {
    box-shadow: inset 18px 0 28px -14px var(--paper-gutter);
  }

  .center-gutter {
    position: relative;
    background: linear-gradient(
      90deg,
      rgba(0, 0, 0, 0.12) 0%,
      var(--paper-gutter) 48%,
      rgba(0, 0, 0, 0.28) 50%,
      var(--paper-gutter) 52%,
      rgba(0, 0, 0, 0.08) 100%
    );
    display: flex;
    flex-direction: column;
    justify-content: space-evenly;
    align-items: center;
    padding: 64px 0;
  }

  .thread-knot {
    width: 10px;
    height: 3px;
    border-radius: 2px;
    background: var(--cover-stitch);
    opacity: 0.72;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
  }

  .page-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    border-bottom: 1px solid var(--paper-rule);
    padding-bottom: 10px;
  }

  .page-kicker {
    display: block;
    font-family: var(--font-mono);
    font-size: 0.65rem;
    letter-spacing: 0.18em;
    color: var(--ink-muted);
    margin-bottom: 4px;
  }

  .page-kicker.truth {
    color: var(--vermilion);
  }

  .date-line {
    display: flex;
    align-items: baseline;
    gap: 10px;
  }

  time {
    font-size: 1.05rem;
    font-weight: 600;
    letter-spacing: 0.04em;
  }

  .spread-counter {
    font-family: var(--font-mono);
    font-size: 0.7rem;
    color: var(--ink-muted);
  }

  .hanko-box {
    width: 42px;
    height: 42px;
    border: 2px solid var(--vermilion);
    color: var(--vermilion);
    border-radius: 3px;
    display: grid;
    place-items: center;
    font-size: 1.25rem;
    font-weight: 700;
    transform: rotate(-4deg);
    background: rgba(181, 50, 42, 0.06);
    flex-shrink: 0;
  }

  .ascii-scene-panel {
    position: relative;
    height: 142px;
    border: 1px solid var(--paper-rule);
    border-radius: 4px;
    padding: 6px 8px 18px;
    background: rgba(128, 108, 82, 0.05);
  }

  .ascii-scene-panel.large {
    height: 210px;
  }

  .scene-caption {
    position: absolute;
    right: 8px;
    bottom: 3px;
    font-family: var(--font-mono);
    font-size: 0.62rem;
    color: var(--ink-muted);
    letter-spacing: 0.08em;
  }

  .spread-title-input {
    width: 100%;
    background: transparent;
    border: none;
    border-bottom: 1px solid var(--paper-rule);
    padding: 4px 0 8px;
    color: var(--ink-primary);
    font-family: var(--font-serif);
    font-size: 1.28rem;
    font-weight: 600;
    outline: none;
    user-select: text;
  }

  .ink-textarea {
    flex: 1;
    width: 100%;
    min-height: 120px;
    resize: none;
    border: none;
    outline: none;
    background: repeating-linear-gradient(
      180deg,
      transparent 0px,
      transparent 29px,
      var(--paper-rule) 30px
    );
    color: var(--ink-primary);
    font-family: var(--font-serif);
    font-size: 0.98rem;
    line-height: 30px;
    padding: 2px 4px;
    user-select: text;
  }

  .meter-row {
    display: flex;
    gap: 10px;
    font-family: var(--font-mono);
    font-size: 0.72rem;
    color: var(--ink-muted);
  }

  .meter-chip strong {
    color: var(--ink-primary);
  }

  .new-spread-btn,
  .action-ink-btn {
    background: transparent;
    border: 1px solid var(--vermilion);
    color: var(--vermilion);
    border-radius: 3px;
    padding: 5px 11px;
    font-family: var(--font-serif);
    font-size: 0.78rem;
    cursor: pointer;
    transition: background 0.16s ease, color 0.16s ease;
  }

  .new-spread-btn:hover,
  .action-ink-btn:hover {
    background: var(--vermilion);
    color: #fff8ee;
  }

  .emotion-strip {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding: 6px 0;
  }

  .emotion-empty {
    font-size: 0.76rem;
    color: var(--ink-muted);
    font-style: italic;
  }

  .emotion-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 1px solid var(--paper-rule);
    background: rgba(128, 108, 82, 0.08);
    border-radius: 99px;
    padding: 3px 9px;
    font-size: 0.74rem;
  }

  .emo-bar {
    width: 34px;
    height: 4px;
    border-radius: 2px;
    background: var(--paper-rule);
    overflow: hidden;
  }

  .emo-bar i {
    display: block;
    height: 100%;
    background: var(--vermilion);
  }

  .emotion-pill small {
    font-family: var(--font-mono);
    font-size: 0.65rem;
    color: var(--ink-muted);
  }

  .somatic-footer {
    display: flex;
    flex-direction: column;
    gap: 8px;
    border-top: 1px solid var(--paper-rule);
    padding-top: 8px;
  }

  .body-feel-field {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 0.76rem;
    color: var(--ink-muted);
  }

  .body-feel-field input {
    flex: 1;
    background: transparent;
    border: none;
    border-bottom: 1px dashed var(--paper-rule);
    color: var(--ink-primary);
    font-family: var(--font-serif);
    font-size: 0.84rem;
    padding: 3px 2px;
    outline: none;
    user-select: text;
  }

  .tag-strip {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }

  .ink-tag {
    font-family: var(--font-mono);
    font-size: 0.68rem;
    color: var(--ink-muted);
    background: rgba(128, 108, 82, 0.09);
    padding: 2px 7px;
    border-radius: 3px;
  }

  .page-corner {
    position: absolute;
    bottom: 10px;
    background: transparent;
    border: 1px solid var(--paper-rule);
    color: var(--ink-muted);
    font-family: var(--font-mono);
    font-size: 0.7rem;
    padding: 4px 10px;
    border-radius: 3px;
    cursor: pointer;
    transition: all 0.16s ease;
  }

  .page-corner.prev {
    left: 24px;
  }

  .page-corner.next {
    right: 24px;
  }

  .page-corner:hover:not(:disabled) {
    border-color: var(--vermilion);
    color: var(--vermilion);
    transform: translateY(-1px);
  }

  .page-corner:disabled {
    opacity: 0.35;
    cursor: default;
  }

  /* 3D Page-Curl Flipping Leaf Overlay */
  .flip-leaf {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 50%;
    z-index: 20;
    background: linear-gradient(90deg, var(--paper-edge), var(--paper-base) 18%, var(--paper-base));
    box-shadow: 0 10px 36px rgba(0, 0, 0, 0.34);
    pointer-events: none;
  }

  .flip-leaf.flip-next {
    right: 0;
    transform-origin: left center;
    animation: curlNext 0.34s cubic-bezier(0.32, 0.04, 0.22, 1) forwards;
  }

  .flip-leaf.flip-prev {
    left: 0;
    transform-origin: right center;
    animation: curlPrev 0.34s cubic-bezier(0.32, 0.04, 0.22, 1) forwards;
  }

  .flip-leaf-sheen {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      90deg,
      rgba(0, 0, 0, 0.18),
      rgba(255, 255, 255, 0.18) 38%,
      rgba(0, 0, 0, 0.12)
    );
  }

  @keyframes curlNext {
    0% {
      transform: rotateY(0deg) skewY(0deg);
    }
    50% {
      transform: rotateY(-90deg) skewY(-2.5deg);
    }
    100% {
      transform: rotateY(-180deg) skewY(0deg);
    }
  }

  @keyframes curlPrev {
    0% {
      transform: rotateY(0deg) skewY(0deg);
    }
    50% {
      transform: rotateY(90deg) skewY(2.5deg);
    }
    100% {
      transform: rotateY(180deg) skewY(0deg);
    }
  }

  /* Staggered Rice-Paper Index Edge Tabs */
  .edge-tabs {
    position: absolute;
    right: -54px;
    top: 24px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    z-index: 8;
  }

  .edge-tab {
    width: 54px;
    padding: 8px 4px;
    border-radius: 0 6px 6px 0;
    border: 1px solid rgba(0, 0, 0, 0.22);
    border-left: none;
    background: var(--paper-edge);
    color: var(--ink-muted);
    cursor: pointer;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    box-shadow: 4px 4px 10px rgba(0, 0, 0, 0.26);
    transition: transform 0.16s ease, background 0.16s ease;
  }

  .edge-tab span {
    font-size: 0.92rem;
    font-weight: 700;
  }

  .edge-tab small {
    font-family: var(--font-mono);
    font-size: 0.56rem;
    letter-spacing: 0.04em;
  }

  .edge-tab.active {
    background: var(--paper-base);
    color: var(--vermilion);
    transform: translateX(4px);
  }

  .edge-tab.shelf-tab {
    margin-top: 14px;
    background: var(--vermilion);
    color: #fdf6ea;
  }

  .rapid-scrubber {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 2px 14px 0;
  }

  .rapid-scrubber input[type='range'] {
    flex: 1;
    accent-color: var(--vermilion);
    cursor: pointer;
  }

  .scrub-label {
    font-family: var(--font-mono);
    font-size: 0.68rem;
    color: rgba(245, 237, 224, 0.66);
  }

  /* Secondary Book Tabs (Index, Search, Theme) */
  .panel-heading {
    margin: 0;
    font-size: 1.2rem;
    font-weight: 600;
  }

  .index-list {
    flex: 1;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .index-row {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    text-align: left;
    padding: 10px 12px;
    background: rgba(128, 108, 82, 0.06);
    border: 1px solid var(--paper-rule);
    border-radius: 4px;
    color: var(--ink-primary);
    cursor: pointer;
  }

  .index-row.active,
  .index-row:hover {
    border-color: var(--vermilion);
  }

  .idx-date {
    font-family: var(--font-mono);
    font-size: 0.72rem;
    color: var(--ink-muted);
    flex-shrink: 0;
  }

  .idx-title {
    flex: 1;
    font-size: 0.92rem;
  }

  .idx-mark {
    color: var(--vermilion);
    font-weight: 700;
  }

  .search-form {
    display: flex;
    gap: 8px;
  }

  .search-form input {
    flex: 1;
    padding: 8px 10px;
    border: 1px solid var(--paper-rule);
    background: rgba(128, 108, 82, 0.06);
    color: var(--ink-primary);
    font-family: var(--font-serif);
    border-radius: 4px;
    user-select: text;
  }

  .hit-title {
    display: block;
    margin-top: 2px;
    font-size: 0.92rem;
  }

  .hit-snippet,
  .muted-note {
    margin: 4px 0 0;
    font-size: 0.8rem;
    color: var(--ink-muted);
    line-height: 1.45;
  }

  .theme-grid {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .theme-card {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 12px;
    border: 1px solid var(--paper-rule);
    border-radius: 5px;
    background: rgba(128, 108, 82, 0.05);
    color: var(--ink-primary);
    text-align: left;
    cursor: pointer;
  }

  .theme-card.selected {
    border-color: var(--vermilion);
    box-shadow: inset 0 0 0 1px var(--vermilion);
  }

  .theme-preview {
    width: 44px;
    height: 44px;
    border-radius: 4px;
    border: 1.5px solid;
    display: grid;
    place-items: center;
    font-weight: 700;
    flex-shrink: 0;
  }

  .theme-meta {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .theme-meta small {
    font-size: 0.74rem;
    color: var(--ink-muted);
  }

  .scene-chip-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .scene-chip {
    padding: 8px 10px;
    border-radius: 4px;
    border: 1px solid var(--paper-rule);
    background: rgba(128, 108, 82, 0.06);
    color: var(--ink-primary);
    font-family: var(--font-serif);
    font-size: 0.82rem;
    cursor: pointer;
    text-align: left;
  }

  .scene-chip.selected {
    border-color: var(--vermilion);
    color: var(--vermilion);
  }
</style>
