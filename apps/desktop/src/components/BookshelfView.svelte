<script lang="ts">
  /**
   * Raw Physical Fanned Stack of Old Burnt Edo Wahon Books — ZERO Surrounding Box!
   *
   * Directly floats your weathered, charred-edge thread-bound volumes on the desktop,
   * each featuring coarse hemp stitching, vertical Yuji Syuku brush Daisen slips,
   * carved crimson Hanko seals, and heavy high-render Braille-ASCII cover crests.
   */

  import {
    closeWindow,
    minimizeWindow,
    startDragWindow,
    type Book,
    type BookTheme,
    type CoverFabric,
    type CreateBookRequest,
  } from '../lib/bridge';
  import { EDO_BRAILLE_STAMPS } from '../lib/edoAsciiStamps';
  import { playClaspSound, playPaperTurnSound } from '../lib/edoAudio';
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
  const CRESTS = [
    EDO_BRAILLE_STAMPS.quiet_hope,
    EDO_BRAILLE_STAMPS.serenity,
    EDO_BRAILLE_STAMPS.melancholy,
    EDO_BRAILLE_STAMPS.clarity,
  ];

  const fannedBooks = $derived(
    books.map((book, idx) => ({
      book,
      fabric: COVER_FABRICS[book.cover_fabric],
      palette: BOOK_THEMES[book.theme],
      crest: CRESTS[idx % CRESTS.length],
      tilt: idx === 0 ? -1.4 : idx === 1 ? 0.6 : 1.5,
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

  function handleDrag(e: PointerEvent) {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, select')) return;
    void startDragWindow();
  }
</script>

<!-- ZERO Surrounding Box: Only Your Weathered Burnt Edo Books Fanned Directly on Desktop! -->
<section
  class="burnt-stack-stage"
  aria-label="SUTRA Volumes"
  role="presentation"
  onpointerdown={handleDrag}
>
  <!-- Torn Burnt Paper Slips Floating Lightly Above the Stack -->
  <div class="stack-top-scraps">
    <div class="stack-title-scrap">
      <HankoSeal glyph="書架" size={32} filled={true} />
      <div>
        <h1>SUTRA Library</h1>
        <span>Weathered thread-bound volumes</span>
      </div>
    </div>

    <div class="stack-ctrl-scraps">
      <button type="button" class="torn-action-scrap" onclick={() => (creating = !creating)}>
        {creating ? 'Close Binder ×' : '＋ Bind New Volume'}
      </button>
      <button type="button" class="scrap-dot" onclick={() => void minimizeWindow()} aria-label="Minimize">−</button>
      <button type="button" class="scrap-dot close" onclick={() => void closeWindow()} aria-label="Close">×</button>
    </div>
  </div>

  {#if creating}
    <form
      class="torn-binder-sheet"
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
          <input type="text" bind:value={newSubtitle} placeholder="e.g. Ash Notes & Quiet Days" />
        </label>
        <label class="narrow">
          <span>Seal</span>
          <input type="text" maxlength="2" bind:value={newSeal} />
        </label>
      </div>
      <div class="binder-row">
        <label>
          <span>Singed Paper</span>
          <select bind:value={newTheme}>
            {#each themes as t (t.id)}
              <option value={t.id}>{t.kanji} · {t.name}</option>
            {/each}
          </select>
        </label>
        <label>
          <span>Weathered Cloth</span>
          <select bind:value={newFabric}>
            {#each fabrics as f (f.id)}
              <option value={f.id}>{f.name}</option>
            {/each}
          </select>
        </label>
        <button type="submit" class="torn-submit-btn" disabled={submitting}>
          {submitting ? 'Stitching Hemp…' : 'Bind Volume onto Shelf'}
        </button>
      </div>
    </form>
  {/if}

  <!-- Fanned Physical Burnt Edo Wahon Volumes Resting Directly on Desk -->
  <div class="fanned-volumes-row">
    {#each fannedBooks as item (item.book.id)}
      <div class={['volume-unit', item.book.id === activeBookId && 'active']} style="--tilt: {item.tilt}deg;">
        <button
          type="button"
          class={['burnt-volume-cover', item.fabric.lightCover && 'light']}
          style="
            --b-tex: url('{item.fabric.textureUrl}');
            --b-base: {item.fabric.base};
          "
          onclick={() => {
            playClaspSound();
            onSelectBook(item.book, false);
          }}
          aria-label={`Inspect ${item.book.title} cover`}
        >
          <!-- Coarse Hand-Tied Hemp Spine Thread -->
          <svg class="mini-hemp-svg" viewBox="0 0 24 310" preserveAspectRatio="none" aria-hidden="true">
            <line x1="17" y1="12" x2="17" y2="298" stroke={item.fabric.stitch} stroke-width="1.8" />
            <line x1="0" y1="12" x2="17" y2="12" stroke={item.fabric.stitch} stroke-width="1.8" />
            <line x1="0" y1="298" x2="17" y2="298" stroke={item.fabric.stitch} stroke-width="1.8" />
            {#each [68, 130, 192, 254] as sy (sy)}
              <line x1="0" y1={sy} x2="17" y2={sy} stroke={item.fabric.stitch} stroke-width="1.8" />
              <circle cx="17" cy={sy} r="2.2" fill="#120b06" />
            {/each}
          </svg>

          <div class="vol-top">
            <div class="vol-daisen">
              <strong>{item.book.title}</strong>
              {#if item.book.subtitle}
                <em>{item.book.subtitle}</em>
              {/if}
            </div>
            <HankoSeal glyph={item.book.seal_inscription} size={30} filled={true} />
          </div>

          <!-- Heavy High-Render Braille-ASCII Woodblock Crest Pasted on Cover -->
          <div class="vol-ascii-plate">
            <pre>{item.crest}</pre>
          </div>

          <span class="vol-paper-tag">{item.palette.kanji} · {item.palette.name}</span>
        </button>

        <div class="vol-actions">
          <button
            type="button"
            class="vol-slip-btn"
            onclick={() => {
              playClaspSound();
              onSelectBook(item.book, false);
            }}
          >
            Cover
          </button>
          <button
            type="button"
            class="vol-slip-btn open"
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
</section>

<style>
  .burnt-stack-stage {
    width: 100%;
    height: 100%;
    padding: 20px 28px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 18px;
  }

  .stack-top-scraps {
    width: min(920px, 95%);
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
  }

  .stack-title-scrap {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 14px;
    background-color: #dfcfa9;
    background-image: url('/assets/materials/burnt_washi_page.jpg');
    background-size: cover;
    border: 1.4px solid #352315;
    box-shadow: 0 6px 14px rgba(12, 7, 3, 0.28);
  }

  .stack-title-scrap h1 {
    margin: 0;
    font-family: var(--font-brush);
    font-size: 1.24rem;
    font-weight: 400;
    color: #1b130d;
  }

  .stack-title-scrap span {
    font-size: 0.7rem;
    color: #543e29;
  }

  .stack-ctrl-scraps {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .torn-action-scrap {
    background: #8f261b;
    color: #f4e6ca;
    border: 1.4px solid #44130d;
    padding: 6px 14px;
    font-family: var(--font-brush);
    font-size: 0.82rem;
    cursor: pointer;
    box-shadow: 0 5px 12px rgba(12, 7, 3, 0.3);
  }

  .scrap-dot {
    width: 24px;
    height: 24px;
    border: 1.2px solid #352315;
    background: #dfcfa9;
    color: #1f150e;
    font-size: 0.78rem;
    display: grid;
    place-items: center;
    cursor: pointer;
  }

  .scrap-dot.close:hover { background: #8f261b; color: #fff6e8; }

  .torn-binder-sheet {
    width: min(920px, 95%);
    padding: 12px 16px;
    background-color: #dfcfa9;
    background-image: url('/assets/materials/burnt_washi_page.jpg');
    background-size: cover;
    border: 1.6px solid #2b1d12;
    box-shadow: 0 12px 24px rgba(12, 7, 3, 0.32);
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
    min-width: 160px;
    display: flex;
    flex-direction: column;
    gap: 3px;
    font-family: var(--font-brush);
    font-size: 0.76rem;
    color: #463320;
  }

  .binder-row label.narrow { flex: 0 0 68px; min-width: 68px; }

  .binder-row input,
  .binder-row select {
    background: rgba(246, 236, 212, 0.82);
    border: 1.2px solid #3c2918;
    color: #1c130c;
    padding: 6px 8px;
    font-family: var(--font-serif);
    font-size: 0.8rem;
    user-select: text;
  }

  .torn-submit-btn {
    background: #241810;
    color: #f0e1c2;
    border: none;
    padding: 7px 15px;
    font-family: var(--font-brush);
    font-size: 0.82rem;
    cursor: pointer;
  }

  .fanned-volumes-row {
    display: flex;
    justify-content: center;
    align-items: flex-end;
    gap: 28px;
    flex-wrap: wrap;
  }

  .volume-unit {
    width: 240px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    transform: rotate(var(--tilt, 0deg));
    transition: transform 0.2s var(--ease);
    will-change: transform;
  }

  .volume-unit:hover {
    transform: rotate(0deg) translate3d(0, -8px, 0);
  }

  .burnt-volume-cover {
    position: relative;
    height: 320px;
    padding: 14px 14px 12px 30px;
    text-align: left;
    background-color: var(--b-base);
    background-image:
      radial-gradient(ellipse at 50% 50%, transparent 45%, rgba(14, 8, 3, 0.45) 100%),
      var(--b-tex);
    background-size: 100% 100%, cover;
    border: 1.6px solid #24170d;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 10px;
    overflow: hidden;
    cursor: pointer;
    box-shadow:
      8px 0 0 #ccb892,
      10px 14px 28px rgba(12, 7, 3, 0.48);
  }

  .volume-unit.active .burnt-volume-cover {
    outline: 2px solid #9b291e;
    outline-offset: 2px;
  }

  .mini-hemp-svg {
    position: absolute;
    left: 0;
    top: 0;
    width: 24px;
    height: 100%;
    pointer-events: none;
  }

  .vol-top {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 8px;
  }

  .vol-daisen {
    flex: 1;
    background-color: #dfcfa9;
    background-image: url('/assets/materials/burnt_washi_page.jpg');
    background-size: cover;
    border: 1.4px solid #1f150d;
    outline: 1px solid rgba(155, 41, 30, 0.4);
    outline-offset: -3px;
    padding: 7px 8px;
    color: #1a120c;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .vol-daisen strong { font-family: var(--font-brush); font-size: 0.96rem; font-weight: 400; line-height: 1.15; }
  .vol-daisen em { font-size: 0.66rem; color: #4e3a26; }

  .vol-ascii-plate {
    flex: 1;
    background-color: #dfcfa9;
    background-image: url('/assets/materials/burnt_washi_page.jpg');
    background-size: cover;
    border: 1.4px solid #1f150d;
    display: grid;
    place-items: center;
    padding: 6px;
    overflow: hidden;
  }

  .vol-ascii-plate pre {
    margin: 0;
    font-family: var(--font-mono);
    font-size: 0.62rem;
    line-height: 0.94;
    color: #1a120c;
    letter-spacing: -0.02em;
  }

  .vol-paper-tag {
    font-family: var(--font-mono);
    font-size: 0.6rem;
    color: rgba(244, 232, 206, 0.96);
    text-shadow: 0 1px 2px rgba(10, 6, 3, 0.88);
  }

  .burnt-volume-cover.light .vol-paper-tag {
    color: rgba(244, 232, 206, 0.96);
    text-shadow: 0 1px 3px rgba(10, 6, 3, 0.92);
  }

  .vol-actions {
    display: flex;
    gap: 6px;
  }

  .vol-slip-btn {
    flex: 1;
    background-color: #dfcfa9;
    background-image: url('/assets/materials/burnt_washi_page.jpg');
    background-size: cover;
    border: 1.2px solid #352315;
    color: #1f150d;
    font-family: var(--font-brush);
    font-size: 0.78rem;
    padding: 5px 8px;
    cursor: pointer;
    box-shadow: 0 4px 10px rgba(12, 7, 3, 0.24);
  }

  .vol-slip-btn.open {
    background: #241810;
    color: #f0e1c2;
    border-color: #241810;
  }
</style>
