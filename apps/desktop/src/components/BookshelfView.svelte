<script lang="ts">
  import type { Book, BookTheme, CoverFabric, CreateBookRequest } from '../lib/bridge';
  import { getAsanohaSilkPattern } from '../lib/edoMaterials';
  import { BOOK_THEMES, COVER_FABRICS } from '../lib/themes';
  import HankoSeal from './HankoSeal.svelte';

  interface Props {
    books: Book[];
    activeBookId: string | null;
    onSelectBook: (book: Book, openImmediately: boolean) => void;
    onCreateBook: (req: CreateBookRequest) => Promise<void>;
    onMinimize: () => void;
    onClose: () => void;
  }

  let {
    books,
    activeBookId,
    onSelectBook,
    onCreateBook,
    onMinimize,
    onClose,
  }: Props = $props();

  let creating = $state(false);
  let submitting = $state(false);
  let title = $state('');
  let subtitle = $state('');
  let seal = $state('心');
  let theme = $state<BookTheme>('washi_ink');
  let fabric = $state<CoverFabric>('charcoal_silk');
  let errorMsg = $state('');

  const sealPresets = ['経', '心', '夢', '静', '道', '詩', '月', '桜'];
  const themeList = Object.values(BOOK_THEMES);
  const fabricList = Object.values(COVER_FABRICS);

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (!title.trim()) {
      errorMsg = 'Give this volume a title first.';
      return;
    }
    errorMsg = '';
    submitting = true;
    try {
      await onCreateBook({
        title: title.trim(),
        subtitle: subtitle.trim(),
        theme,
        cover_fabric: fabric,
        seal_inscription: seal,
      });
      title = '';
      subtitle = '';
      creating = false;
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Failed to bind volume';
    } finally {
      submitting = false;
    }
  }
</script>

<section class="library-shrine" aria-label="SUTRA Wooden Bookshelf">
  <header class="shrine-header" data-tauri-drag-region>
    <div class="shrine-title">
      <HankoSeal glyph="書架" size={44} title="Library Seal" filled={true} />
      <div>
        <h1>SUTRA Library</h1>
        <p>Hand-stitched Edo ink volumes resting on cedar</p>
      </div>
    </div>

    <div class="shrine-controls">
      <button
        type="button"
        class="bind-cta"
        onclick={() => {
          creating = !creating;
          errorMsg = '';
        }}
      >
        {creating ? 'Close Bindery' : '+ Bind New Volume'}
      </button>
      <button type="button" class="win-glyph" onclick={onMinimize} aria-label="Minimize window">
        ─
      </button>
      <button type="button" class="win-glyph" onclick={onClose} aria-label="Close window">
        ×
      </button>
    </div>
  </header>

  {#if creating}
    <form class="bindery-bench" onsubmit={handleSubmit}>
      <div class="bench-inputs">
        <label class="field">
          <span>Volume Title</span>
          <input
            type="text"
            bind:value={title}
            placeholder="e.g. Autumn Reflections"
            maxlength="80"
          />
        </label>
        <label class="field">
          <span>Subtitle</span>
          <input
            type="text"
            bind:value={subtitle}
            placeholder="e.g. Tea, ink & quiet evenings"
            maxlength="80"
          />
        </label>
      </div>

      <div class="bench-pickers">
        <div class="picker-row">
          <span class="picker-lbl">Paper</span>
          <div class="chip-wrap">
            {#each themeList as t (t.id)}
              <button
                type="button"
                class={['pick-chip', theme === t.id && 'selected']}
                onclick={() => (theme = t.id)}
              >
                <span class="dot" style="background: {t.paperBase}; border-color: {t.inkPrimary};"></span>
                {t.name}
              </button>
            {/each}
          </div>
        </div>

        <div class="picker-row">
          <span class="picker-lbl">Silk Cover</span>
          <div class="chip-wrap">
            {#each fabricList as f (f.id)}
              <button
                type="button"
                class={['pick-chip', fabric === f.id && 'selected']}
                onclick={() => (fabric = f.id)}
              >
                <span class="dot" style="background: {f.base}; border-color: {f.stitch};"></span>
                {f.name}
              </button>
            {/each}
          </div>
        </div>

        <div class="picker-row">
          <span class="picker-lbl">Hanko</span>
          <div class="chip-wrap">
            {#each sealPresets as glyph (glyph)}
              <button
                type="button"
                class={['pick-chip', seal === glyph && 'selected']}
                onclick={() => (seal = glyph)}
              >
                {glyph}
              </button>
            {/each}
          </div>
        </div>
      </div>

      {#if errorMsg}
        <p class="bench-error">{errorMsg}</p>
      {/if}

      <div class="bench-submit">
        <button type="submit" class="stitch-btn" disabled={submitting}>
          {submitting ? 'Stitching Silk...' : 'Bind Volume onto Shelf'}
        </button>
      </div>
    </form>
  {/if}

  <div class="cedar-alcove">
    <div class="alcove-epigraph" aria-hidden="true">
      <span class="rule"></span>
      <span>सूत्र · A silk thread binds every fleeting day</span>
      <span class="rule"></span>
    </div>

    <div class="volumes-row">
      {#each books as book (book.id)}
        <div class={['volume-stand', book.id === activeBookId && 'active']}>
          <button
            type="button"
            class="shelf-volume"
            style="
              --fb: {COVER_FABRICS[book.cover_fabric].base};
              --fa: {COVER_FABRICS[book.cover_fabric].accent};
              --fs: {COVER_FABRICS[book.cover_fabric].stitch};
              --fborder: {COVER_FABRICS[book.cover_fabric].border};
              --brocade: {getAsanohaSilkPattern(COVER_FABRICS[book.cover_fabric].border)};
            "
            onclick={() => onSelectBook(book, false)}
            aria-label={`Select ${book.title}`}
          >
            <span class="vol-binding" aria-hidden="true">
              <span class="vol-cord"></span>
              <i></i><i></i><i></i><i></i>
            </span>
            <span class="vol-face">
              <span class="vol-top">
                <HankoSeal glyph={book.seal_inscription} size={34} title="Volume Seal" filled={true} />
              </span>
              <span class="vol-daisen">
                <span class="vol-daisen-inner">
                  <strong>{book.title}</strong>
                  {#if book.subtitle}
                    <small>{book.subtitle}</small>
                  {/if}
                </span>
              </span>
              <span class="vol-paper-tag">{BOOK_THEMES[book.theme].kanji} · {BOOK_THEMES[book.theme].name}</span>
            </span>
          </button>

          <div class="stand-links">
            <button type="button" class="link-quiet" onclick={() => onSelectBook(book, false)}>
              Inspect Cover
            </button>
            <button type="button" class="link-open" onclick={() => onSelectBook(book, true)}>
              Open Spread →
            </button>
          </div>
        </div>
      {/each}
    </div>

    <div class="cedar-shelf-plank" aria-hidden="true"></div>
  </div>
</section>

<style>
  .library-shrine {
    width: 100%;
    height: 100%;
    padding: 20px 28px 24px;
    background:
      radial-gradient(ellipse at 50% 10%, rgba(212, 166, 98, 0.12), transparent 56%),
      linear-gradient(180deg, #211812 0%, #130e0b 100%);
    border-radius: 12px;
    border: 1px solid rgba(198, 159, 89, 0.3);
    box-shadow: 0 32px 72px rgba(0, 0, 0, 0.72);
    color: #f4ebdc;
    display: flex;
    flex-direction: column;
    gap: 16px;
    overflow: hidden;
  }

  .shrine-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-bottom: 12px;
    border-bottom: 1px solid rgba(198, 159, 89, 0.22);
  }

  .shrine-title {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  h1 {
    margin: 0;
    font-size: 1.32rem;
    letter-spacing: 0.08em;
    font-weight: 700;
  }

  .shrine-title p {
    margin: 2px 0 0;
    font-size: 0.76rem;
    color: rgba(244, 235, 220, 0.62);
    font-style: italic;
  }

  .shrine-controls {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .bind-cta {
    background: transparent;
    border: 1px solid rgba(208, 168, 102, 0.55);
    color: #f0d7a7;
    padding: 6px 13px;
    font-family: var(--font-serif);
    font-size: 0.8rem;
    cursor: pointer;
    border-radius: 2px;
    transition: background 0.16s ease;
  }

  .bind-cta:hover {
    background: rgba(181, 50, 42, 0.78);
    border-color: #d45248;
    color: #fff;
  }

  .win-glyph {
    width: 26px;
    height: 26px;
    border: 1px solid rgba(244, 235, 220, 0.22);
    background: rgba(0, 0, 0, 0.25);
    color: rgba(244, 235, 220, 0.82);
    cursor: pointer;
    border-radius: 2px;
  }

  .win-glyph:hover {
    background: rgba(181, 50, 42, 0.8);
  }

  .bindery-bench {
    background: rgba(245, 237, 224, 0.05);
    border: 1px solid rgba(198, 159, 89, 0.28);
    padding: 14px 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .bench-inputs {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 0.72rem;
    color: rgba(244, 235, 220, 0.76);
  }

  .field input {
    background: rgba(10, 7, 5, 0.6);
    border: 1px solid rgba(198, 159, 89, 0.3);
    padding: 7px 10px;
    color: #f6efe2;
    font-family: var(--font-serif);
    user-select: text;
  }

  .bench-pickers {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .picker-row {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .picker-lbl {
    min-width: 72px;
    font-size: 0.72rem;
    color: rgba(244, 235, 220, 0.68);
  }

  .chip-wrap {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }

  .pick-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: rgba(0, 0, 0, 0.34);
    border: 1px solid rgba(244, 235, 220, 0.2);
    color: #f4ebdc;
    padding: 4px 9px;
    font-size: 0.74rem;
    cursor: pointer;
  }

  .pick-chip.selected {
    border-color: #d94c42;
    background: rgba(181, 50, 42, 0.3);
  }

  .dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    border: 1.5px solid;
  }

  .bench-error {
    margin: 0;
    color: #f3887f;
    font-size: 0.76rem;
  }

  .bench-submit {
    display: flex;
    justify-content: flex-end;
  }

  .stitch-btn {
    background: #c59d58;
    color: #19130e;
    border: none;
    padding: 7px 16px;
    font-weight: 700;
    cursor: pointer;
  }

  .cedar-alcove {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 18px;
    min-height: 0;
    overflow-y: auto;
  }

  .alcove-epigraph {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 0 12px;
    font-size: 0.78rem;
    letter-spacing: 0.16em;
    color: #dfc89c;
    font-style: italic;
    opacity: 0.7;
  }

  .alcove-epigraph .rule {
    flex: 1;
    height: 1px;
    background: linear-gradient(90deg, transparent, rgba(198, 159, 89, 0.45), transparent);
  }

  .volumes-row {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(226px, 1fr));
    gap: 26px;
    align-items: end;
    padding: 4px 12px 0;
  }

  .volume-stand {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .shelf-volume {
    position: relative;
    height: 304px;
    width: 100%;
    padding: 0;
    display: grid;
    grid-template-columns: 38px 1fr;
    background-color: var(--fb);
    background-image:
      linear-gradient(110deg, rgba(255, 255, 255, 0.07), transparent 36%, rgba(0, 0, 0, 0.34)),
      var(--brocade),
      linear-gradient(155deg, var(--fb), var(--fa));
    border: 1px solid var(--fborder);
    border-radius: 4px 9px 9px 4px;
    box-shadow:
      0 20px 34px rgba(0, 0, 0, 0.62),
      6px 6px 0 -1px #e4d6be,
      10px 9px 0 -2px #bfa988;
    color: #f5ede0;
    cursor: pointer;
    text-align: left;
    transition: transform 0.24s cubic-bezier(0.22, 0.84, 0.28, 1), box-shadow 0.24s ease;
    overflow: hidden;
  }

  .volume-stand.active .shelf-volume {
    box-shadow:
      0 22px 38px rgba(0, 0, 0, 0.68),
      0 0 0 1.5px #d4af6a,
      6px 6px 0 -1px #e4d6be,
      10px 9px 0 -2px #bfa988;
  }

  .shelf-volume:hover {
    transform: translateY(-7px);
  }

  .vol-binding {
    position: relative;
    background: rgba(0, 0, 0, 0.36);
    border-right: 1px solid var(--fborder);
    display: flex;
    flex-direction: column;
    justify-content: space-evenly;
    align-items: flex-start;
    padding: 28px 0;
  }

  .vol-cord {
    position: absolute;
    top: 16px;
    bottom: 16px;
    left: 22px;
    width: 2.5px;
    background: var(--fs);
    opacity: 0.72;
  }

  .vol-binding i {
    display: block;
    width: 24px;
    height: 2.5px;
    background: var(--fs);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.7);
  }

  .vol-face {
    padding: 16px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }

  .vol-top {
    display: flex;
    justify-content: flex-end;
  }

  .vol-daisen {
    padding: 4px;
    background: linear-gradient(155deg, #f8f1e4, #e7d6b9);
    border: 1px solid #cbb690;
    box-shadow: 0 8px 18px rgba(0, 0, 0, 0.36);
  }

  .vol-daisen-inner {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 10px 11px;
    border: 1px solid #2b221a;
    color: #1c1713;
  }

  .vol-daisen-inner strong {
    font-size: 0.96rem;
    line-height: 1.24;
  }

  .vol-daisen-inner small {
    font-size: 0.72rem;
    color: #5e4f40;
    font-style: italic;
  }

  .vol-paper-tag {
    font-family: var(--font-mono);
    font-size: 0.64rem;
    color: rgba(245, 237, 224, 0.68);
  }

  .stand-links {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .link-quiet {
    background: none;
    border: none;
    color: rgba(244, 235, 220, 0.65);
    font-size: 0.74rem;
    cursor: pointer;
    padding: 2px 4px;
  }

  .link-quiet:hover {
    color: #f4ebdc;
  }

  .link-open {
    background: rgba(197, 157, 88, 0.14);
    border: 1px solid rgba(197, 157, 88, 0.42);
    color: #eed4a0;
    padding: 4px 10px;
    font-size: 0.74rem;
    cursor: pointer;
  }

  .link-open:hover {
    background: rgba(197, 157, 88, 0.28);
  }

  .cedar-shelf-plank {
    height: 22px;
    margin-top: 6px;
    border-radius: 3px;
    background: linear-gradient(180deg, #684429 0%, #462b18 45%, #2b180c 100%);
    box-shadow:
      0 14px 28px rgba(0, 0, 0, 0.68),
      inset 0 1px 0 rgba(255, 224, 182, 0.26);
  }
</style>
