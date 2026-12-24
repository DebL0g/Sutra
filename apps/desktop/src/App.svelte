<script lang="ts">
  import { onMount } from 'svelte';
  import { FALLBACK_STATUS, fetchCoreStatus, type CoreStatus } from './lib/bridge';

  let status = $state<CoreStatus>(FALLBACK_STATUS);
  let loaded = $state(false);

  const coverAscii = [
    '        .  *    .      *      .   ',
    '    .     /\\       /\\    .       ',
    '        _/  \\_   _/  \\_    *     ',
    '   ~ ~ /  ..  \\_/  ..  \\ ~ ~ ~   ',
    '  ====/________________\\=======  ',
    '      ~  ~   ~~~   ~  ~    ~     ',
  ].join('\n');

  onMount(async () => {
    status = await fetchCoreStatus();
    loaded = true;
  });
</script>

<main class="desk">
  <section class="book-cover" data-tauri-drag-region aria-label="SUTRA Journal Cover">
    <div class="silk-spine" aria-hidden="true">
      <span class="stitch"></span>
      <span class="stitch"></span>
      <span class="stitch"></span>
      <span class="stitch"></span>
    </div>

    <div class="cover-face">
      <div class="hanko-seal" title="SUTRA Seal">経</div>

      <header class="title-plaque">
        <h1>{status.app_name}</h1>
        <p class="subtitle">सूत्र · Silk-Bound Ink Journal</p>
      </header>

      <pre class="ascii-engraving" aria-label="Sumi-e mountain ASCII engraving">{coverAscii}</pre>

      <footer class="engine-meta">
        <span>Core v{status.core_version}</span>
        <span>Protocol v{status.protocol_version}</span>
        <span>{loaded ? 'Ready' : 'Awakening...'}</span>
      </footer>
    </div>
  </section>
</main>

<style>
  .desk {
    width: 100%;
    height: 100%;
    display: grid;
    place-items: center;
    padding: 24px;
  }

  .book-cover {
    position: relative;
    display: grid;
    grid-template-columns: 44px 1fr;
    width: min(460px, 100%);
    height: min(620px, 100%);
    background: linear-gradient(145deg, #2d2824 0%, #1c1815 100%);
    border-radius: 4px 14px 14px 4px;
    box-shadow:
      0 24px 48px rgba(10, 8, 6, 0.5),
      inset 0 0 0 1px rgba(194, 155, 89, 0.25);
    overflow: hidden;
  }

  .silk-spine {
    background: #171412;
    border-right: 1px solid rgba(194, 155, 89, 0.28);
    display: flex;
    flex-direction: column;
    justify-content: space-evenly;
    align-items: center;
    padding: 40px 0;
  }

  .stitch {
    width: 24px;
    height: 2px;
    background: var(--gold-thread);
    opacity: 0.85;
    box-shadow: 0 0 6px rgba(194, 155, 89, 0.35);
  }

  .cover-face {
    padding: 36px 32px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    align-items: center;
    color: var(--washi-bg);
  }

  .hanko-seal {
    align-self: flex-end;
    width: 44px;
    height: 44px;
    border: 2px solid var(--vermilion-seal);
    color: var(--vermilion-seal);
    background: rgba(181, 50, 42, 0.1);
    display: grid;
    place-items: center;
    font-size: 1.35rem;
    font-weight: 700;
    border-radius: 3px;
  }

  .title-plaque {
    text-align: center;
    padding: 18px 28px;
    background: var(--washi-bg);
    color: var(--sumi-ink);
    border: 1px solid var(--washi-edge);
    box-shadow: 0 8px 20px rgba(0, 0, 0, 0.25);
  }

  h1 {
    margin: 0;
    letter-spacing: 0.28em;
    font-size: 1.85rem;
    text-indent: 0.28em;
  }

  .subtitle {
    margin: 6px 0 0;
    font-size: 0.8rem;
    color: var(--sumi-muted);
    letter-spacing: 0.08em;
  }

  .ascii-engraving {
    margin: 0;
    font-family: var(--font-mono);
    font-size: 0.82rem;
    line-height: 1.35;
    color: rgba(244, 236, 224, 0.78);
    text-align: center;
  }

  .engine-meta {
    width: 100%;
    display: flex;
    justify-content: space-between;
    font-family: var(--font-mono);
    font-size: 0.7rem;
    color: rgba(244, 236, 224, 0.55);
    border-top: 1px solid rgba(194, 155, 89, 0.2);
    padding-top: 12px;
  }
</style>
