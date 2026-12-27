<script lang="ts">
  import { onDestroy } from 'svelte';
  import { renderBurnRitual } from '../lib/bridge';

  interface Props {
    open: boolean;
    entryTitle: string;
    hardWipe: boolean;
    onClose: () => void;
    onConfirmBurn: (hardWipe: boolean) => Promise<void>;
  }

  let { open, entryTitle, hardWipe, onClose, onConfirmBurn }: Props = $props();

  let progress = $state(0);
  let holding = $state(false);
  let asciiLines = $state<string[]>([
    '══════════════════════════════════════════',
    '  Press and hold to release this leaf     ',
    '  into glowing embers and quiet ash.      ',
    '══════════════════════════════════════════',
  ]);
  let timer: ReturnType<typeof setInterval> | null = null;
  let localHardWipe = $state(false);
  let burning = $state(false);

  $effect(() => {
    if (open) {
      progress = 0;
      holding = false;
      burning = false;
      localHardWipe = hardWipe;
      void refreshFrame(0);
    } else {
      stopHold();
    }
  });

  async function refreshFrame(p: number): Promise<void> {
    try {
      const frame = await renderBurnRitual(46, 12, p, 42);
      asciiLines = frame.lines;
    } catch {
      // Fallback frame already shown.
    }
  }

  function startHold(): void {
    if (holding || burning) return;
    holding = true;
    timer = setInterval(() => {
      if (!holding || burning) return;
      progress = Math.min(1, progress + 0.08);
      if (progress >= 1) {
        burning = true;
        stopHold();
        void (async () => {
          try {
            await refreshFrame(1);
            await onConfirmBurn(localHardWipe);
            onClose();
          } finally {
            burning = false;
          }
        })();
        return;
      }
      void refreshFrame(progress);
    }, 95);
  }

  function stopHold(): void {
    holding = false;
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    if (progress < 1 && !burning) {
      progress = 0;
      void refreshFrame(0);
    }
  }

  onDestroy(() => {
    if (timer) clearInterval(timer);
  });
</script>

<svelte:window onblur={stopHold} />

{#if open}
  <div class="burn-backdrop" role="dialog" aria-modal="true" aria-label="Impermanence Burn Ritual">
    <div class="burn-modal">
      <header class="b-head">
        <div class="b-title">
          <span class="b-seal">火</span>
          <div>
            <h2>Impermanence Burn Ritual</h2>
            <small>{entryTitle || 'Untitled Leaf'}</small>
          </div>
        </div>
        <button type="button" class="b-close" onclick={onClose} aria-label="Cancel burn">×</button>
      </header>

      <pre class="b-ascii" aria-hidden="true">{asciiLines.join('\n')}</pre>

      <label class="b-check">
        <input type="checkbox" bind:checked={localHardWipe} />
        <span>Hard-wipe text, attachments, and FTS5 search index permanently</span>
      </label>

      <button
        type="button"
        class="b-hold-btn"
        onpointerdown={startHold}
        onpointerup={stopHold}
        onpointerleave={stopHold}
        onpointercancel={stopHold}
      >
        <span class="b-fill" style="width: {Math.round(progress * 100)}%;"></span>
        <span class="b-label">
          {progress > 0 ? `Burning to ash… ${Math.round(progress * 100)}%` : '火 Hold to Burn Leaf to Ash'}
        </span>
      </button>
    </div>
  </div>
{/if}

<style>
  .burn-backdrop {
    position: fixed;
    inset: 0;
    z-index: 86;
    background: rgba(12, 8, 6, 0.78);
    backdrop-filter: blur(4px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }

  .burn-modal {
    width: min(480px, 92vw);
    background: #1b1512;
    color: #f6efe0;
    border: 2px solid #b53b2b;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.65);
    padding: 16px 18px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .b-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .b-title {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .b-seal {
    width: 30px;
    height: 30px;
    background: #b53b2b;
    color: #f6efe0;
    display: grid;
    place-items: center;
    font-family: var(--font-brush);
    font-size: 1.05rem;
  }

  .b-title h2 {
    margin: 0;
    font-family: var(--font-brush);
    font-size: 1.2rem;
    font-weight: 500;
  }

  .b-title small {
    color: #e8b058;
    font-size: 0.74rem;
  }

  .b-close {
    width: 28px;
    height: 28px;
    border: 1px solid #594438;
    background: transparent;
    color: #f6efe0;
    cursor: pointer;
  }

  .b-ascii {
    margin: 0;
    padding: 10px;
    background: #110d0b;
    border: 1px solid #4a2a20;
    color: #f29d52;
    font-family: var(--font-mono, monospace);
    font-size: 0.72rem;
    line-height: 1.2;
    overflow: hidden;
    text-align: center;
  }

  .b-check {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 0.76rem;
    color: #dcd1bc;
  }

  .b-hold-btn {
    position: relative;
    height: 42px;
    border: 1.5px solid #e8b058;
    background: #8e281c;
    color: #f6efe0;
    font-family: var(--font-brush);
    font-size: 1rem;
    cursor: pointer;
    overflow: hidden;
    user-select: none;
  }

  .b-fill {
    position: absolute;
    inset: 0 auto 0 0;
    background: rgba(232, 176, 88, 0.42);
    transition: width 0.08s linear;
  }

  .b-label {
    position: relative;
    z-index: 1;
  }
</style>
