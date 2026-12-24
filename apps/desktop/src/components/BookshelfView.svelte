<script lang="ts">
  import type { Book, BookTheme, CoverFabric, CreateBookRequest } from '../lib/bridge';
  import { BOOK_THEMES, COVER_FABRICS } from '../lib/themes';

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

<section class="shelf-frame" aria-label="SUTRA Wooden Bookshelf">
  <header class="shelf-header" data-tauri-drag-region>
    <div class="shelf-title-group">
      <span class="shelf-seal">書架</span>
      <div>
        <h1>SUTRA Library</h1>
        <p>Thread-bound volumes on your cedar shelf</p>
      </div>
    </div>

    <div class="shelf-actions">
      <button
        type="button"
        class="bind-btn"
        onclick={() => {
          creating = !creating;
          errorMsg = '';
        }}
      >
        {creating ? 'Cancel Binding' : '+ Bind New Volume'}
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
    <form class="craft-bench" onsubmit={handleSubmit}>
      <div class="craft-row">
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

      <div class="craft-pickers">
        <div class="picker-group">
          <span class="picker-label">Paper Theme</span>
          <div class="chip-row">
            {#each themeList as t (t.id)}
              <button
                type="button"
                class={['swatch-chip', theme === t.id && 'selected']}
                onclick={() => (theme = t.id)}
              >
                <span class="dot" style="background: {t.paperBase}; border-color: {t.inkPrimary};"></span>
                {t.name}
              </button>
            {/each}
          </div>
        </div>

        <div class="picker-group">
          <span class="picker-label">Silk Binding</span>
          <div class="chip-row">
            {#each fabricList as f (f.id)}
              <button
                type="button"
                class={['swatch-chip', fabric === f.id && 'selected']}
                onclick={() => (fabric = f.id)}
              >
                <span class="dot" style="background: {f.base}; border-color: {f.stitch};"></span>
                {f.name}
              </button>
            {/each}
          </div>
        </div>

        <div class="picker-group">
          <span class="picker-label">Hanko Seal</span>
          <div class="chip-row">
            {#each sealPresets as glyph (glyph)}
              <button
                type="button"
                class={['seal-chip', seal === glyph && 'selected']}
                onclick={() => (seal = glyph)}
              >
                {glyph}
              </button>
            {/each}
          </div>
        </div>
      </div>

      {#if errorMsg}
        <p class="form-error">{errorMsg}</p>
      {/if}

      <div class="craft-footer">
        <button type="submit" class="submit-bind" disabled={submitting}>
          {submitting ? 'Stitching Silk...' : 'Bind Volume onto Shelf'}
        </button>
      </div>
    </form>
  {/if}

  <div class="cedar-wall">
    <div class="shelf-epigraph" aria-hidden="true">
      <span class="epigraph-line"></span>
      <span class="epigraph-text">सूत्र · A thread binds every fleeting day</span>
      <span class="epigraph-line"></span>
    </div>
    <div class="books-row">
      {#each books as book (book.id)}
        <div class={['volume-slot', book.id === activeBookId && 'active']}>
          <button
            type="button"
            class="mini-book"
            style="--fb: {COVER_FABRICS[book.cover_fabric].base}; --fa: {COVER_FABRICS[book.cover_fabric].accent}; --fs: {COVER_FABRICS[book.cover_fabric].stitch}; --fborder: {COVER_FABRICS[book.cover_fabric].border};"
            onclick={() => onSelectBook(book, false)}
            aria-label={`Select ${book.title}`}
          >
            <span class="mini-spine" aria-hidden="true">
              <i></i><i></i><i></i><i></i>
            </span>
            <span class="mini-face">
              <span class="mini-seal">{book.seal_inscription}</span>
              <span class="mini-daisen">
                <strong>{book.title}</strong>
                {#if book.subtitle}
                  <small>{book.subtitle}</small>
                {/if}
              </span>
              <span class="mini-theme">{BOOK_THEMES[book.theme].kanji} · {BOOK_THEMES[book.theme].name}</span>
            </span>
          </button>

          <div class="slot-actions">
            <button
              type="button"
              class="slot-link"
              onclick={() => onSelectBook(book, false)}
            >
              Inspect Cover
            </button>
            <button
              type="button"
              class="slot-open"
              onclick={() => onSelectBook(book, true)}
            >
              Open Spread →
            </button>
          </div>
        </div>
      {/each}
    </div>
    <div class="cedar-plank" aria-hidden="true"></div>
  </div>
</section>

<style>
  .shelf-frame {
    width: 100%;
    height: 100%;
    padding: 20px 26px 24px;
    background:
      radial-gradient(circle at 50% 0%, rgba(196, 152, 86, 0.12), transparent 55%),
      linear-gradient(180deg, #211914 0%, #15100d 100%);
    border-radius: 14px;
    border: 1px solid rgba(198, 159, 89, 0.28);
    box-shadow: 0 28px 64px rgba(0, 0, 0, 0.65);
    color: #f3eadc;
    display: flex;
    flex-direction: column;
    gap: 18px;
    overflow: hidden;
  }

  .shelf-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-bottom: 12px;
    border-bottom: 1px solid rgba(198, 159, 89, 0.2);
  }

  .shelf-title-group {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .shelf-seal {
    width: 42px;
    height: 42px;
    border: 2px solid #c94037;
    color: #e4564c;
    background: rgba(181, 50, 42, 0.14);
    border-radius: 3px;
    display: grid;
    place-items: center;
    font-size: 0.95rem;
    font-weight: 700;
  }

  h1 {
    margin: 0;
    font-size: 1.3rem;
    letter-spacing: 0.08em;
    font-weight: 600;
  }

  .shelf-title-group p {
    margin: 2px 0 0;
    font-size: 0.78rem;
    color: rgba(243, 234, 220, 0.65);
  }

  .shelf-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .bind-btn {
    background: linear-gradient(180deg, #b5322a, #8d221b);
    color: #fbf5eb;
    border: 1px solid rgba(255, 220, 178, 0.35);
    border-radius: 4px;
    padding: 7px 14px;
    font-family: var(--font-serif);
    font-size: 0.82rem;
    cursor: pointer;
  }

  .win-glyph {
    width: 26px;
    height: 26px;
    border-radius: 4px;
    border: 1px solid rgba(243, 234, 220, 0.2);
    background: rgba(0, 0, 0, 0.25);
    color: rgba(243, 234, 220, 0.8);
    cursor: pointer;
    display: grid;
    place-items: center;
  }

  .win-glyph:hover {
    background: rgba(181, 50, 42, 0.75);
  }

  .craft-bench {
    background: rgba(245, 237, 224, 0.06);
    border: 1px solid rgba(198, 159, 89, 0.24);
    border-radius: 8px;
    padding: 14px 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .craft-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 0.75rem;
    color: rgba(243, 234, 220, 0.78);
  }

  .field input {
    background: rgba(12, 9, 7, 0.55);
    border: 1px solid rgba(198, 159, 89, 0.32);
    border-radius: 4px;
    padding: 7px 10px;
    color: #f6efe2;
    font-family: var(--font-serif);
    font-size: 0.88rem;
    user-select: text;
  }

  .craft-pickers {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .picker-group {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .picker-label {
    min-width: 88px;
    font-size: 0.74rem;
    color: rgba(243, 234, 220, 0.68);
  }

  .chip-row {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }

  .swatch-chip,
  .seal-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: rgba(0, 0, 0, 0.3);
    border: 1px solid rgba(243, 234, 220, 0.2);
    color: #f3eadc;
    border-radius: 4px;
    padding: 4px 9px;
    font-size: 0.75rem;
    cursor: pointer;
  }

  .swatch-chip.selected,
  .seal-chip.selected {
    border-color: #e4564c;
    background: rgba(181, 50, 42, 0.28);
  }

  .dot {
    width: 11px;
    height: 11px;
    border-radius: 50%;
    border: 1.5px solid;
  }

  .form-error {
    margin: 0;
    color: #f2847c;
    font-size: 0.78rem;
  }

  .craft-footer {
    display: flex;
    justify-content: flex-end;
  }

  .submit-bind {
    background: #c59d58;
    color: #1a140f;
    font-weight: 700;
    border: none;
    border-radius: 4px;
    padding: 7px 16px;
    cursor: pointer;
  }

  .cedar-wall {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 18px;
    min-height: 0;
    overflow-y: auto;
    padding: 8px 6px 4px;
  }

  .shelf-epigraph {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 0 12px;
    opacity: 0.65;
  }

  .epigraph-line {
    flex: 1;
    height: 1px;
    background: linear-gradient(90deg, transparent, rgba(198, 159, 89, 0.45), transparent);
  }

  .epigraph-text {
    font-size: 0.78rem;
    letter-spacing: 0.16em;
    color: #dfc89c;
    font-style: italic;
  }

  .books-row {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 24px;
    align-items: end;
    padding: 8px 10px 0;
  }

  .volume-slot {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .mini-book {
    position: relative;
    height: 292px;
    width: 100%;
    padding: 0;
    display: grid;
    grid-template-columns: 32px 1fr;
    background: linear-gradient(150deg, var(--fb), var(--fa));
    border: 1px solid var(--fborder);
    border-radius: 3px 10px 10px 3px;
    box-shadow:
      0 18px 28px rgba(0, 0, 0, 0.52),
      4px 5px 0 -1px #d9cab0;
    color: #f5ede0;
    cursor: pointer;
    text-align: left;
    transition: transform 0.2s ease, box-shadow 0.2s ease;
    overflow: hidden;
  }

  .volume-slot.active .mini-book {
    box-shadow:
      0 18px 34px rgba(0, 0, 0, 0.6),
      0 0 0 2px #c59d58,
      4px 5px 0 -1px #d9cab0;
  }

  .mini-book:hover {
    transform: translateY(-6px);
  }

  .mini-spine {
    background: rgba(0, 0, 0, 0.34);
    border-right: 1px solid var(--fborder);
    display: flex;
    flex-direction: column;
    justify-content: space-evenly;
    align-items: center;
    padding: 26px 0;
  }

  .mini-spine i {
    display: block;
    width: 18px;
    height: 2px;
    background: var(--fs);
  }

  .mini-face {
    padding: 16px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }

  .mini-seal {
    align-self: flex-end;
    width: 30px;
    height: 30px;
    border: 1.5px solid #d44a40;
    color: #eb5d52;
    border-radius: 2px;
    display: grid;
    place-items: center;
    font-size: 0.92rem;
    font-weight: 700;
  }

  .mini-daisen {
    background: #f5ede0;
    color: #1d1814;
    padding: 12px;
    border: 1px solid #d5c2a0;
    display: flex;
    flex-direction: column;
    gap: 4px;
    box-shadow: 0 6px 14px rgba(0, 0, 0, 0.26);
  }

  .mini-daisen strong {
    font-size: 0.98rem;
    line-height: 1.25;
  }

  .mini-daisen small {
    font-size: 0.72rem;
    color: #625344;
    font-style: italic;
  }

  .mini-theme {
    font-family: var(--font-mono);
    font-size: 0.66rem;
    color: rgba(245, 237, 224, 0.68);
  }

  .slot-actions {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0 2px;
  }

  .slot-link {
    background: none;
    border: none;
    color: rgba(243, 234, 220, 0.68);
    font-size: 0.74rem;
    cursor: pointer;
    padding: 2px 4px;
  }

  .slot-link:hover {
    color: #f3eadc;
  }

  .slot-open {
    background: rgba(197, 157, 88, 0.16);
    border: 1px solid rgba(197, 157, 88, 0.4);
    color: #ebd29f;
    border-radius: 3px;
    padding: 4px 10px;
    font-size: 0.74rem;
    cursor: pointer;
  }

  .slot-open:hover {
    background: rgba(197, 157, 88, 0.3);
  }

  .cedar-plank {
    height: 18px;
    margin-top: 12px;
    border-radius: 3px;
    background: linear-gradient(180deg, #5b3b24 0%, #3d2515 62%, #29180d 100%);
    box-shadow:
      0 10px 24px rgba(0, 0, 0, 0.6),
      inset 0 1px 0 rgba(255, 219, 175, 0.22);
  }
</style>
