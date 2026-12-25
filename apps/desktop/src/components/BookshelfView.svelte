<script lang="ts">
  import type { Book, BookTheme, CoverFabric, CreateBookRequest } from '../lib/bridge';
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
  let submitting = $state(false);
  let title = $state('');
  let subtitle = $state('');
  let seal = $state('心');
  let theme = $state<BookTheme>('washi_ink');
  let fabric = $state<CoverFabric>('indigo_cloth');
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
  <header class="shrine-header">
    <div class="shrine-title">
      <HankoSeal glyph="書架" size={44} title="Library Seal" filled={true} />
      <div>
        <h1>SUTRA Library</h1>
        <p>Hand-stitched antique Edo ink volumes resting on cedar</p>
      </div>
    </div>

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
          <span class="picker-lbl">Cloth Cover</span>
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
              --fs: {COVER_FABRICS[book.cover_fabric].stitch};
              --ftint: {COVER_FABRICS[book.cover_fabric].tintOverlay};
              --furl: url('{COVER_FABRICS[book.cover_fabric].textureUrl}');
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
    padding: 24px 36px 28px;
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
    border-bottom: 1px solid rgba(212, 174, 112, 0.25);
  }

  .shrine-title {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  h1 {
    margin: 0;
    font-size: 1.38rem;
    letter-spacing: 0.08em;
    font-weight: 700;
  }

  .shrine-title p {
    margin: 2px 0 0;
    font-size: 0.78rem;
    color: rgba(244, 235, 220, 0.68);
    font-style: italic;
  }

  .bind-cta {
    background: rgba(24, 15, 9, 0.72);
    border: 1px solid rgba(208, 168, 102, 0.55);
    color: #f0d7a7;
    padding: 7px 14px;
    font-family: var(--font-serif);
    font-size: 0.82rem;
    cursor: pointer;
    border-radius: 3px;
  }

  .bind-cta:hover {
    background: rgba(158, 43, 34, 0.82);
    color: #fff;
  }

  .bindery-bench {
    background: rgba(22, 14, 9, 0.86);
    border: 1px solid rgba(198, 159, 89, 0.34);
    padding: 14px 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .bench-inputs { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .field { display: flex; flex-direction: column; gap: 4px; font-size: 0.72rem; color: rgba(244, 235, 220, 0.76); }
  .field input {
    background: rgba(10, 7, 5, 0.65);
    border: 1px solid rgba(198, 159, 89, 0.32);
    padding: 7px 10px;
    color: #f6efe2;
    font-family: var(--font-serif);
    user-select: text;
  }

  .bench-pickers { display: flex; flex-direction: column; gap: 7px; }
  .picker-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .picker-lbl { min-width: 76px; font-size: 0.72rem; color: rgba(244, 235, 220, 0.68); }
  .chip-wrap { display: flex; gap: 6px; flex-wrap: wrap; }
  .pick-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: rgba(0, 0, 0, 0.36);
    border: 1px solid rgba(244, 235, 220, 0.22);
    color: #f4ebdc;
    padding: 4px 9px;
    font-size: 0.74rem;
    cursor: pointer;
  }
  .pick-chip.selected { border-color: #d94c42; background: rgba(158, 43, 34, 0.35); }
  .dot { width: 10px; height: 10px; border-radius: 50%; border: 1.5px solid; }
  .bench-error { margin: 0; color: #f3887f; font-size: 0.76rem; }
  .bench-submit { display: flex; justify-content: flex-end; }
  .stitch-btn { background: #c59d58; color: #19130e; border: none; padding: 7px 16px; font-weight: 700; cursor: pointer; }

  .cedar-alcove {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 20px;
    min-height: 0;
    overflow-y: auto;
  }

  .alcove-epigraph {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 0 12px;
    font-size: 0.8rem;
    letter-spacing: 0.16em;
    color: #e4cfa5;
    font-style: italic;
    opacity: 0.78;
  }

  .alcove-epigraph .rule {
    flex: 1;
    height: 1px;
    background: linear-gradient(90deg, transparent, rgba(212, 174, 112, 0.45), transparent);
  }

  .volumes-row {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 28px;
    align-items: end;
    padding: 4px 12px 0;
  }

  .volume-stand { display: flex; flex-direction: column; gap: 10px; }

  .shelf-volume {
    position: relative;
    height: 318px;
    width: 100%;
    padding: 0;
    display: grid;
    grid-template-columns: 44px 1fr;
    background-color: var(--fb);
    background-image:
      linear-gradient(110deg, rgba(255, 245, 225, 0.1), transparent 36%, rgba(0, 0, 0, 0.34)),
      linear-gradient(0deg, var(--ftint), var(--ftint)),
      var(--furl);
    background-size: 100% 100%, 100% 100%, cover;
    border: 1px solid rgba(242, 226, 196, 0.25);
    border-radius: 4px 9px 9px 4px;
    box-shadow:
      0 22px 38px rgba(0, 0, 0, 0.65),
      6px 6px 0 -1px #e4d4b6,
      10px 9px 0 -2px #bba57f;
    color: #f5ede0;
    cursor: pointer;
    text-align: left;
    transition: transform 0.24s cubic-bezier(0.22, 0.84, 0.28, 1);
    overflow: hidden;
  }

  .volume-stand.active .shelf-volume {
    box-shadow:
      0 24px 42px rgba(0, 0, 0, 0.7),
      0 0 0 1.5px #d4af6a,
      6px 6px 0 -1px #e4d4b6,
      10px 9px 0 -2px #bba57f;
  }

  .shelf-volume:hover { transform: translateY(-7px); }

  .vol-binding {
    position: relative;
    background: rgba(0, 0, 0, 0.36);
    border-right: 1px solid rgba(242, 226, 196, 0.22);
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
    left: 26px;
    width: 3px;
    background: var(--fs);
    opacity: 0.85;
  }

  .vol-binding i {
    display: block;
    width: 28px;
    height: 3px;
    background: var(--fs);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.72);
  }

  .vol-face { padding: 16px; display: flex; flex-direction: column; justify-content: space-between; }
  .vol-top { display: flex; justify-content: flex-end; }

  .vol-daisen {
    padding: 4px;
    background-color: #ebe0c9;
    background-image: url('/assets/materials/washi_kozo.jpg');
    background-size: cover;
    border: 1px solid #c2aa80;
    box-shadow: 0 8px 18px rgba(0, 0, 0, 0.42);
  }

  .vol-daisen-inner {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 10px 11px;
    border: 1px solid #2b2016;
    color: #1f1812;
  }

  .vol-daisen-inner strong { font-size: 0.96rem; line-height: 1.24; }
  .vol-daisen-inner small { font-size: 0.72rem; color: #5b4b3b; font-style: italic; }
  .vol-paper-tag {
    font-family: var(--font-mono);
    font-size: 0.64rem;
    color: rgba(248, 238, 220, 0.85);
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.85);
  }

  .stand-links { display: flex; justify-content: space-between; align-items: center; }
  .link-quiet { background: none; border: none; color: rgba(244, 235, 220, 0.72); font-size: 0.74rem; cursor: pointer; }
  .link-quiet:hover { color: #fff; }
  .link-open {
    background: rgba(24, 15, 9, 0.72);
    border: 1px solid rgba(197, 157, 88, 0.48);
    color: #eed4a0;
    padding: 4px 11px;
    font-size: 0.74rem;
    cursor: pointer;
  }
  .link-open:hover { background: rgba(158, 43, 34, 0.78); color: #fff; }

  .cedar-shelf-plank {
    height: 22px;
    margin-top: 4px;
    border-radius: 3px;
    background: linear-gradient(180deg, #5e3c23 0%, #3d2413 48%, #221309 100%);
    box-shadow:
      0 14px 28px rgba(0, 0, 0, 0.68),
      inset 0 1px 0 rgba(255, 224, 182, 0.24);
  }
</style>
