<script lang="ts">
  /**
   * Shiori-Grade Architectural Edo Shodana Library Showcase.
   *
   * Harmonizes 100% with Shiori's translucent Shoji panel craft & gallery aesthetic:
   * - ZERO cartoon clip-art SVGs
   * - Warm illuminated cedar shelf ledges inside a rounded translucent Shoji chamber
   * - Real patterned antique Edo Wahon volumes with delicate thin Yotsume-toji threads,
   *   pasted Washi Daisen slips, crimson Hanko seals, and Shiori Velocity 3D Tilt!
   */

  import type { Book, BookTheme, CoverFabric, CreateBookRequest } from '../lib/bridge';
  import { playClaspSound, playPaperTurnSound } from '../lib/edoAudio';
  import { magnetic, velocityTilt } from '../lib/sutraMotion';
  import { BOOK_THEMES, COVER_FABRICS } from '../lib/themes';
  import HankoSeal from './HankoSeal.svelte';

  interface Props {
    books: Book[];
    activeBookId: string | null;
    onSelectBook: (book: Book, openImmediately: boolean) => void;
    onCreateBook: (req: CreateBookRequest) => Promise<void>;
  }

  let { books, activeBookId, onSelectBook, onCreateBook }: Props = $props();

  let creating = $state(false);
  let newTitle = $state('');
  let newSubtitle = $state('');
  let newTheme = $state<BookTheme>('washi_ink');
  let newFabric = $state<CoverFabric>('indigo_cloth');
  let newSeal = $state('心');
  let submitting = $state(false);

  const themes = Object.values(BOOK_THEMES);
  const fabrics = Object.values(COVER_FABRICS);

  const shelfBooks = $derived(
    books.map((book) => ({
      book,
      fabric: COVER_FABRICS[book.cover_fabric],
      palette: BOOK_THEMES[book.theme],
    })),
  );

  async function submitNewBook() {
    if (!newTitle.trim() || submitting) return;
    submitting = true;
    try {
      playClaspSound();
      await onCreateBook({
        title: newTitle.trim(),
        subtitle: newSubtitle.trim(),
        theme: newTheme,
        cover_fabric: newFabric,
        seal_inscription: newSeal.trim() || '経',
      });
      newTitle = '';
      newSubtitle = '';
      creating = false;
    } finally {
      submitting = false;
    }
  }
</script>

<section class="shodana-chamber" aria-label="SUTRA Library">
  <div class="shoji-library-panel">
    <header class="panel-ribbon">
      <div class="ribbon-left">
        <span class="ribbon-kanji">書架</span>
        <div>
          <h1>SUTRA Library</h1>
          <p>Hand-bound Edo Wahon volumes resting in your quiet sanctuary</p>
        </div>
      </div>

      <button
        type="button"
        class="bind-toggle-btn"
        onclick={() => (creating = !creating)}
        {@attach magnetic(0.18)}
      >
        {creating ? 'Close Binder ×' : '＋ Bind New Volume'}
      </button>
    </header>

    {#if creating}
      <form
        class="binder-drawer"
        onsubmit={(e) => {
          e.preventDefault();
          void submitNewBook();
        }}
      >
        <div class="binder-row">
          <label>
            <span>Volume Title</span>
            <input type="text" bind:value={newTitle} placeholder="e.g. Autumn Reflections" required />
          </label>
          <label>
            <span>Subtitle</span>
            <input type="text" bind:value={newSubtitle} placeholder="e.g. Tea Notes & Quiet Days" />
          </label>
          <label class="narrow">
            <span>Hanko</span>
            <input type="text" maxlength="2" bind:value={newSeal} />
          </label>
        </div>

        <div class="binder-row">
          <label>
            <span>Sanctuary World &amp; Paper</span>
            <select bind:value={newTheme}>
              {#each themes as t (t.id)}
                <option value={t.id}>{t.kanji} · {t.name} ({t.worldName})</option>
              {/each}
            </select>
          </label>
          <label>
            <span>Woodblock Cover Cloth</span>
            <select bind:value={newFabric}>
              {#each fabrics as f (f.id)}
                <option value={f.id}>{f.name}</option>
              {/each}
            </select>
          </label>
          <button type="submit" class="bind-submit-btn" disabled={submitting}>
            {submitting ? 'Stitching Silk…' : 'Bind Volume onto Shelf'}
          </button>
        </div>
      </form>
    {/if}

    <!-- Illuminated Architectural Shodana Shelf Stage -->
    <div class="shelf-stage">
      <div class="shelf-whisper">सूत्र · A silk thread binds every fleeting day</div>

      <div class="books-gallery-row">
        {#each shelfBooks as item (item.book.id)}
          <div class={['volume-slot', item.book.id === activeBookId && 'active']}>
            <button
              type="button"
              class={['wahon-card', item.fabric.lightCover && 'light']}
              style="
                --b-tex: url('{item.fabric.textureUrl}');
                --b-base: {item.fabric.base};
                --b-accent: {item.palette.accent};
              "
              {@attach velocityTilt(7)}
              onclick={() => {
                playClaspSound();
                onSelectBook(item.book, false);
              }}
              aria-label={`Inspect ${item.book.title} cover`}
            >
              <!-- Delicate Authentic Thin Yotsume-toji Spine Stitching -->
              <svg class="mini-spine-svg" viewBox="0 0 22 280" preserveAspectRatio="none" aria-hidden="true">
                <line x1="15" y1="10" x2="15" y2="270" stroke={item.fabric.stitch} stroke-width="1.6" />
                <line x1="0" y1="10" x2="15" y2="10" stroke={item.fabric.stitch} stroke-width="1.6" />
                <line x1="0" y1="270" x2="15" y2="270" stroke={item.fabric.stitch} stroke-width="1.6" />
                {#each [62, 118, 174, 230] as sy (sy)}
                  <line x1="0" y1={sy} x2="15" y2={sy} stroke={item.fabric.stitch} stroke-width="1.6" />
                {/each}
              </svg>

              <div class="card-top-meta">
                <span class="world-pill">{item.palette.worldName}</span>
                <HankoSeal glyph={item.book.seal_inscription} size={30} filled={true} />
              </div>

              <div class="card-daisen">
                <strong>{item.book.title}</strong>
                {#if item.book.subtitle}
                  <em>{item.book.subtitle}</em>
                {/if}
              </div>

              <span class="card-paper-tag">{item.palette.kanji} · {item.palette.name}</span>
            </button>

            <div class="slot-actions">
              <button
                type="button"
                class="slot-btn"
                onclick={() => {
                  playClaspSound();
                  onSelectBook(item.book, false);
                }}
              >
                Inspect Cover
              </button>
              <button
                type="button"
                class="slot-btn primary"
                onclick={() => {
                  playPaperTurnSound();
                  onSelectBook(item.book, true);
                }}
              >
                Open →
              </button>
            </div>
          </div>
        {/each}
      </div>

      <!-- Sculpted Illuminated Cedar Shelf Ledge -->
      <div class="cedar-shelf-ledge" aria-hidden="true">
        <div class="ledge-glow"></div>
      </div>
    </div>
  </div>
</section>

<style>
  .shodana-chamber {
    width: 100%;
    height: 100%;
    padding: 4px 16px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .shoji-library-panel {
    width: min(1060px, 96%);
    height: min(650px, 96%);
    border-radius: 18px;
    background: var(--shoji-bg);
    border: 1px solid color-mix(in srgb, var(--accent-2) 26%, var(--shoji-border));
    box-shadow:
      0 24px 56px rgba(0, 0, 0, 0.48),
      inset 0 1px 0 rgba(255, 248, 232, 0.1);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .panel-ribbon {
    padding: 12px 20px;
    background: var(--shoji-ribbon);
    border-bottom: 1px solid var(--shoji-border);
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
  }

  .ribbon-left {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .ribbon-kanji {
    width: 38px;
    height: 38px;
    border-radius: 10px;
    display: grid;
    place-items: center;
    background: var(--accent-soft);
    border: 1px solid var(--accent-glow);
    color: var(--accent-2);
    font-family: var(--font-display);
    font-size: 14px;
    font-weight: 600;
  }

  .ribbon-left h1 {
    margin: 0;
    font-family: var(--font-display);
    font-size: 1.24rem;
    font-weight: 600;
    color: var(--text-light);
  }

  .ribbon-left p {
    margin: 2px 0 0;
    font-family: var(--font-brand);
    font-size: 0.94rem;
    font-style: italic;
    color: var(--text-light-muted);
  }

  .bind-toggle-btn {
    background: linear-gradient(120deg, var(--accent), var(--accent-2));
    border: none;
    color: #141210;
    font-weight: 600;
    font-size: 12px;
    padding: 7px 15px;
    border-radius: 9px;
    cursor: pointer;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.28);
  }

  .binder-drawer {
    padding: 14px 20px;
    background: rgba(10, 12, 14, 0.56);
    border-bottom: 1px solid var(--shoji-border);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .binder-row {
    display: flex;
    gap: 12px;
    align-items: flex-end;
    flex-wrap: wrap;
  }

  .binder-row label {
    flex: 1;
    min-width: 170px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 11px;
    color: var(--text-light-muted);
  }

  .binder-row label.narrow {
    flex: 0 0 72px;
    min-width: 72px;
  }

  .binder-row input,
  .binder-row select {
    background: rgba(255, 248, 232, 0.06);
    border: 1px solid var(--shoji-border);
    color: var(--text-light);
    padding: 7px 10px;
    border-radius: 8px;
    font-family: var(--font-serif);
    font-size: 12.5px;
    user-select: text;
  }

  .bind-submit-btn {
    background: var(--accent-soft);
    border: 1px solid var(--accent-glow);
    color: var(--text-light);
    padding: 8px 16px;
    border-radius: 8px;
    font-size: 12px;
    cursor: pointer;
  }

  .shelf-stage {
    flex: 1;
    min-height: 0;
    padding: 20px 32px 24px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 18px;
    overflow-y: auto;
  }

  .shelf-whisper {
    text-align: center;
    font-family: var(--font-brand);
    font-size: 1rem;
    font-style: italic;
    letter-spacing: 0.08em;
    color: var(--accent-2);
    opacity: 0.85;
  }

  .books-gallery-row {
    display: flex;
    justify-content: center;
    align-items: flex-end;
    gap: 28px;
    flex-wrap: wrap;
  }

  .volume-slot {
    width: 214px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .wahon-card {
    position: relative;
    height: 286px;
    padding: 14px 14px 12px 28px;
    text-align: left;
    background-color: var(--b-base);
    background-image: var(--b-tex);
    background-size: cover;
    border: 1px solid rgba(246, 232, 206, 0.24);
    border-radius: 4px 10px 10px 4px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    overflow: hidden;
    cursor: pointer;
    box-shadow:
      8px 0 0 #efe4d0,
      12px 16px 34px rgba(0, 0, 0, 0.48);
    transition: border-color 0.2s var(--ease), box-shadow 0.2s var(--ease);
    will-change: transform;
  }

  .volume-slot.active .wahon-card {
    border-color: var(--accent-2);
    box-shadow:
      8px 0 0 #efe4d0,
      0 0 0 2px var(--accent-glow),
      12px 18px 36px rgba(0, 0, 0, 0.56);
  }

  .mini-spine-svg {
    position: absolute;
    left: 0;
    top: 0;
    width: 22px;
    height: 100%;
    pointer-events: none;
  }

  .card-top-meta {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 6px;
  }

  .world-pill {
    font-family: var(--font-mono);
    font-size: 9.5px;
    padding: 2px 7px;
    border-radius: 99px;
    background: rgba(14, 16, 18, 0.62);
    color: #f6efe2;
    border: 1px solid rgba(255, 248, 232, 0.2);
  }

  .card-daisen {
    background-color: #f5ede0;
    background-image: url('/assets/materials/edo_washi_page.jpg');
    background-size: cover;
    border: 1.4px solid #261e17;
    outline: 1px solid rgba(181, 58, 45, 0.35);
    outline-offset: -3px;
    padding: 9px 10px;
    color: #221b15;
    display: flex;
    flex-direction: column;
    gap: 2px;
    box-shadow: 0 6px 14px rgba(0, 0, 0, 0.28);
  }

  .card-daisen strong {
    font-family: var(--font-display);
    font-size: 0.94rem;
    line-height: 1.18;
  }

  .card-daisen em {
    font-family: var(--font-brand);
    font-size: 0.84rem;
    color: #5c4d3e;
  }

  .card-paper-tag {
    font-family: var(--font-mono);
    font-size: 10px;
    color: rgba(250, 244, 232, 0.92);
    text-shadow: 0 1px 3px rgba(0, 0, 0, 0.7);
  }

  .wahon-card.light .card-paper-tag {
    color: #46392c;
    text-shadow: none;
  }

  .slot-actions {
    display: flex;
    gap: 6px;
  }

  .slot-btn {
    flex: 1;
    background: rgba(255, 248, 232, 0.06);
    border: 1px solid var(--shoji-border);
    color: var(--text-light-muted);
    font-size: 11.5px;
    padding: 6px 8px;
    border-radius: 8px;
    cursor: pointer;
    transition: background 0.16s ease, color 0.16s ease, border-color 0.16s ease;
  }

  .slot-btn:hover {
    color: var(--text-light);
    border-color: var(--accent-glow);
  }

  .slot-btn.primary {
    background: var(--accent-soft);
    border-color: var(--accent-glow);
    color: var(--accent-2);
    font-weight: 600;
  }

  .cedar-shelf-ledge {
    position: relative;
    height: 16px;
    margin: -6px 12px 0;
    border-radius: 6px;
    background: linear-gradient(180deg, #6b4931 0%, #442c1c 58%, #26180f 100%);
    border: 1px solid rgba(246, 232, 206, 0.16);
    box-shadow: 0 14px 28px rgba(0, 0, 0, 0.56);
  }

  .ledge-glow {
    position: absolute;
    inset: 0 24px auto;
    height: 1px;
    background: linear-gradient(90deg, transparent, var(--accent-2), transparent);
    opacity: 0.45;
  }
</style>
