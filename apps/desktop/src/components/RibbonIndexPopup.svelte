<script lang="ts">
  /**
   * Compact Silk-Ribbon Index & SQLite FTS5 Search Popup.
   * Summoned by clicking the crimson silk bookmark ribbon at the top of the spine —
   * keeps the open book 100% free of sidebars or right-edge tab stacks.
   */
  import type { SearchHit, SpreadBundle } from '../lib/bridge';

  interface Props {
    open: boolean;
    spreads: SpreadBundle[];
    currentIndex: number;
    onClose: () => void;
    onSelectIndex: (idx: number) => void;
    onNewSpread: () => void;
    onSearch: (query: string) => Promise<SearchHit[]>;
  }

  let { open, spreads, currentIndex, onClose, onSelectIndex, onNewSpread, onSearch }: Props = $props();

  let searchQuery = $state('');
  let searchHits = $state<SearchHit[]>([]);
  let searching = $state(false);
  let hasSearched = $state(false);

  async function runSearch() {
    searching = true;
    hasSearched = true;
    try {
      searchHits = await onSearch(searchQuery);
    } finally {
      searching = false;
    }
  }

  function jumpToEntry(entryId: string) {
    const idx = spreads.findIndex((s) => s.entry.id === entryId);
    if (idx >= 0) {
      onSelectIndex(idx);
      onClose();
    }
  }
</script>

{#if open}
  <div class="ribbon-scrim" role="presentation" onclick={(e) => e.target === e.currentTarget && onClose()}>
    <div class="ribbon-modal" role="dialog" aria-modal="true" aria-label="Volume Index & Search">
      <header class="rm-head">
        <div>
          <span class="rm-kicker">栞 · CHRONICLE &amp; LOCAL FTS5 SEARCH</span>
          <h2>Index &amp; Search</h2>
        </div>
        <div class="rm-actions">
          <button
            type="button"
            class="rm-btn primary"
            onclick={() => {
              onNewSpread();
              onClose();
            }}
          >
            ＋ New Daily Folio
          </button>
          <button type="button" class="rm-close" onclick={onClose} aria-label="Close Index">×</button>
        </div>
      </header>

      <form
        class="rm-search"
        onsubmit={(e) => {
          e.preventDefault();
          void runSearch();
        }}
      >
        <input
          type="search"
          bind:value={searchQuery}
          placeholder="Search words, feelings, or #tags…"
          aria-label="Search journal entries"
        />
        <button type="submit" class="rm-btn primary">{searching ? 'Searching…' : 'Search'}</button>
      </form>

      {#if hasSearched}
        <div class="rm-section">
          <span class="rm-kicker">
            {searchHits.length} {searchHits.length === 1 ? 'Match' : 'Matches'}
          </span>
          <div class="rm-list">
            {#each searchHits as hit (hit.entry_id)}
              <button type="button" class="rm-row" onclick={() => jumpToEntry(hit.entry_id)}>
                <span class="rm-date">{hit.entry_date}</span>
                <div class="rm-hit">
                  <strong>{hit.title || 'Untitled Leaf'}</strong>
                  <p>{hit.snippet}</p>
                </div>
              </button>
            {/each}
          </div>
        </div>
      {/if}

      <div class="rm-section">
        <span class="rm-kicker">ALL LEAVES IN VOLUME ({spreads.length})</span>
        <div class="rm-list">
          {#each spreads as item, idx (item.entry.id)}
            <button
              type="button"
              class={['rm-row', idx === currentIndex && 'active']}
              onclick={() => {
                onSelectIndex(idx);
                onClose();
              }}
            >
              <span class="rm-date">{item.entry.entry_date}</span>
              <strong class="rm-title">{item.entry.title || 'Untitled Leaf'}</strong>
              {#if item.entry.is_bookmarked}
                <span class="rm-pin">栞</span>
              {/if}
            </button>
          {/each}
        </div>
      </div>
    </div>
  </div>
{/if}

<style>
  .ribbon-scrim {
    position: fixed;
    inset: 0;
    z-index: 42;
    background: rgba(20, 14, 9, 0.24);
    display: grid;
    place-items: center;
    padding: 24px;
  }

  .ribbon-modal {
    width: min(560px, 90vw);
    max-height: 70vh;
    background-color: #f4ecdc;
    background-image: url('/assets/materials/soft_washi_albedo.jpg');
    background-size: cover;
    border: 1.4px solid #473322;
    border-radius: 6px;
    box-shadow: 0 24px 60px rgba(14, 9, 5, 0.42);
    padding: 16px 18px;
    color: #211913;
    display: flex;
    flex-direction: column;
    gap: 12px;
    overflow: hidden;
  }

  .rm-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
  .rm-kicker { display: block; font-family: var(--font-mono); font-size: 0.58rem; letter-spacing: 0.14em; color: #6c5742; }
  .rm-head h2 { margin: 2px 0 0; font-family: var(--font-brush); font-size: 1.15rem; font-weight: 400; }
  .rm-actions { display: flex; gap: 8px; align-items: center; }

  .rm-search { display: flex; gap: 6px; }
  .rm-search input {
    flex: 1;
    background: rgba(255, 252, 244, 0.86);
    border: 1px solid rgba(56, 40, 26, 0.34);
    border-radius: 3px;
    padding: 6px 9px;
    font-family: var(--font-serif);
    font-size: 0.8rem;
    color: #211913;
    user-select: text;
  }

  .rm-btn {
    background: rgba(255, 250, 240, 0.8);
    border: 1px solid rgba(56, 40, 26, 0.34);
    border-radius: 3px;
    padding: 5px 11px;
    font-family: var(--font-brush);
    font-size: 0.76rem;
    cursor: pointer;
    color: #211913;
  }

  .rm-btn.primary { background: #2b1f16; color: #f6ebd6; border-color: #2b1f16; }
  .rm-close { width: 28px; height: 28px; border: 1px solid rgba(56, 40, 26, 0.3); border-radius: 3px; background: rgba(255, 250, 240, 0.8); cursor: pointer; }

  .rm-section { display: flex; flex-direction: column; gap: 6px; min-height: 0; overflow-y: auto; }
  .rm-list { display: flex; flex-direction: column; gap: 5px; }

  .rm-row {
    text-align: left;
    background: rgba(255, 251, 242, 0.68);
    border: 1px solid rgba(56, 40, 26, 0.22);
    border-radius: 3px;
    padding: 7px 10px;
    display: flex;
    align-items: center;
    gap: 10px;
    cursor: pointer;
    color: inherit;
  }

  .rm-row.active { border-color: #a63326; background: rgba(166, 51, 38, 0.08); }
  .rm-date { font-family: var(--font-mono); font-size: 0.65rem; color: #6c5742; white-space: nowrap; }
  .rm-title { flex: 1; font-family: var(--font-brush); font-weight: 400; font-size: 0.9rem; }
  .rm-pin { color: #a63326; }
  .rm-hit strong { font-family: var(--font-brush); font-weight: 400; font-size: 0.88rem; }
  .rm-hit p { margin: 2px 0 0; font-size: 0.72rem; color: #5b4836; }
</style>
