<script lang="ts">
  /**
   * Floating In-Context Workshop Popup — pops up gracefully over the open 3D spread
   * (zero external window, zero ugly right-side tabs!) so you stamp ultra-high-render
   * dual-tone ASCII woodblocks, etch photos, pin notes, or switch paper palettes
   * while seeing your live journal page behind it.
   */
  import { onDestroy } from 'svelte';
  import {
    convertPhotoToAscii,
    type AddAttachmentRequest,
    type AsciiPhotoStyle,
    type BookTheme,
    type EmotionKind,
    type SpreadEntry,
    type SpreadSide,
    type SumiSceneKind,
  } from '../lib/bridge';
  import { playHankoStampSound, playPaperTurnSound } from '../lib/edoAudio';
  import {
    EDO_FEELING_STAMPS,
    intensityToPetals,
    petalsToIntensity,
  } from '../lib/edoStamps';
  import type { AsciiRenderMode } from '../lib/gpuAsciiEngine';
  import { BOOK_THEMES, SCENE_CATALOG, type ThemePalette } from '../lib/themes';
  import AsciiStampPlate from './AsciiStampPlate.svelte';
  import SumiAsciiCanvas from './SumiAsciiCanvas.svelte';

  export type WorkshopTab = 'stamps' | 'etch' | 'ink' | 'rituals';

  interface Props {
    open: boolean;
    initialTab?: WorkshopTab;
    entry: SpreadEntry;
    activeTheme: BookTheme;
    palette: ThemePalette;
    asciiMode: AsciiRenderMode;
    activeScene: SumiSceneKind;
    onClose: () => void;
    onPatchEntry: (patch: Partial<SpreadEntry>) => void;
    onAddAttachment: (req: AddAttachmentRequest) => Promise<void>;
    onBurnEntry: (entryId: string, hardWipe: boolean) => Promise<void>;
    onChangeTheme: (theme: BookTheme) => void;
    onChangeAsciiMode: (mode: AsciiRenderMode) => void;
  }

  let {
    open,
    initialTab = 'stamps',
    entry,
    activeTheme,
    palette,
    asciiMode,
    activeScene,
    onClose,
    onPatchEntry,
    onAddAttachment,
    onBurnEntry,
    onChangeTheme,
    onChangeAsciiMode,
  }: Props = $props();

  let tab = $state<WorkshopTab>('stamps');
  let dippingShuniku = $state(false);
  let customHanko = $state('');
  let customEmotionLabel = $state('');
  let tagInput = $state('');

  // Etch studio state
  let etchTool = $state<'photo' | 'fusen' | 'voice' | 'doodle'>('photo');
  let targetSide = $state<SpreadSide>('left_day');
  let photoStyle = $state<AsciiPhotoStyle>('braille_ultra');
  let photoContrast = $state(3);
  let photoCaption = $state('');
  let photoPreviewText = $state('');
  let photoConverting = $state(false);
  let lastPhotoBytes = $state<Uint8Array | null>(null);

  let fusenText = $state('');
  let fusenColor = $state<'ochre' | 'blush' | 'sage' | 'indigo'>('ochre');

  let voiceTitle = $state('');
  let recordingVoice = $state(false);
  let voiceBars = $state<number[]>([2, 4, 3, 5, 6, 4, 2, 3, 5, 4]);
  let voiceMs = $state(0);
  let voiceTimer: ReturnType<typeof setInterval> | null = null;
  let mediaRecorder: MediaRecorder | null = null;

  let doodleTitle = $state('');
  let doodleInk = $state('#211913');
  let doodleCanvas = $state<HTMLCanvasElement | null>(null);
  let doodleDrawing = $state(false);

  // Gallery & Rituals state
  let previewScene = $state<SumiSceneKind>('temple_lantern');
  let capsuleDays = $state(30);
  let burnHardWipe = $state(true);

  const HANKO_PRESETS = [
    { glyph: '静', caption: 'Stillness' },
    { glyph: '心', caption: 'Heart' },
    { glyph: '灯', caption: 'Lantern' },
    { glyph: '夢', caption: 'Dream' },
    { glyph: '花', caption: 'Blossom' },
    { glyph: '風', caption: 'Wind' },
    { glyph: '月', caption: 'Moon' },
    { glyph: '雨', caption: 'Rain' },
  ];
  const TALLY = ['一', '二', '三', '四', '五'];
  const themeList = Object.values(BOOK_THEMES);
  const sceneList = Object.values(SCENE_CATALOG);

  $effect(() => {
    if (open) {
      tab = initialTab;
      previewScene = activeScene;
    }
  });

  const stampCatalogBlocks = $derived(
    EDO_FEELING_STAMPS.map((item) => {
      const activeIdx = entry.emotions.findIndex((e) => e.kind === item.emotion);
      return {
        item,
        activeIdx,
        activeEmo: activeIdx >= 0 ? entry.emotions[activeIdx] : null,
      };
    }),
  );

  function dipShuniku() {
    dippingShuniku = true;
    playHankoStampSound();
    setTimeout(() => {
      dippingShuniku = false;
    }, 240);
  }

  function toggleEmotionStamp(kind: EmotionKind) {
    dipShuniku();
    const exists = entry.emotions.findIndex((e) => e.kind === kind);
    if (exists >= 0) {
      onPatchEntry({ emotions: entry.emotions.filter((_, idx) => idx !== exists) });
    } else {
      onPatchEntry({ emotions: [...entry.emotions, { kind, label: null, intensity: 80 }] });
    }
  }

  function setEmotionPetals(idx: number, petals: number) {
    playHankoStampSound();
    const next = entry.emotions.map((e, i) =>
      i === idx ? { ...e, intensity: petalsToIntensity(petals) } : e,
    );
    onPatchEntry({ emotions: next });
  }

  function addCustomNuance() {
    const trimmed = customEmotionLabel.trim();
    if (!trimmed) return;
    dipShuniku();
    onPatchEntry({
      emotions: [...entry.emotions, { kind: 'custom', label: trimmed, intensity: 80 }],
    });
    customEmotionLabel = '';
  }

  function stampHanko(glyph: string, caption: string) {
    dipShuniku();
    onPatchEntry({
      hanko_stamp: {
        glyph,
        caption,
        stamped_at: new Date().toISOString(),
      },
    });
  }

  function setVitalDrop(field: 'energy_level' | 'calm_level', drop: number) {
    playPaperTurnSound();
    onPatchEntry({ [field]: drop * 20 });
  }

  function addTag() {
    const clean = tagInput.trim().replace(/^#/, '');
    if (!clean || entry.tags.includes(clean)) return;
    onPatchEntry({ tags: [...entry.tags, clean] });
    tagInput = '';
  }

  function removeTag(tag: string) {
    onPatchEntry({ tags: entry.tags.filter((t) => t !== tag) });
  }

  async function runPhotoConversion(bytes: Uint8Array) {
    photoConverting = true;
    try {
      const rendered = await convertPhotoToAscii(bytes, {
        width: 56,
        style: photoStyle,
        invert: false,
        contrast: 0.75 + photoContrast * 0.24,
        brightness: 0,
        edge_boost: 0.48,
        char_aspect: 0.5,
      });
      photoPreviewText = rendered.lines.join('\n');
    } finally {
      photoConverting = false;
    }
  }

  async function handlePhotoFileChange(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    photoCaption = file.name.replace(/\.[^.]+$/, '');
    const bytes = new Uint8Array(await file.arrayBuffer());
    lastPhotoBytes = bytes;
    await runPhotoConversion(bytes);
  }

  async function pastePhotoPolaroid() {
    if (!photoPreviewText.trim()) return;
    playHankoStampSound();
    await onAddAttachment({
      entry_id: entry.id,
      kind: 'photo_ascii_polaroid',
      side: targetSide,
      title: photoCaption.trim() || 'Etched ASCII Print',
      ascii_payload: photoPreviewText,
    });
    photoPreviewText = '';
    photoCaption = '';
    lastPhotoBytes = null;
    onClose();
  }

  async function pinFusenSlip() {
    const trimmed = fusenText.trim();
    if (!trimmed) return;
    playPaperTurnSound();
    await onAddAttachment({
      entry_id: entry.id,
      kind: 'margin_note',
      side: targetSide,
      title: fusenColor,
      ascii_payload: trimmed,
    });
    fusenText = '';
    onClose();
  }

  function barsToAscii(bars: number[]): string {
    const glyphs = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'];
    return bars.map((b) => glyphs[Math.max(0, Math.min(7, b))] ?? '▃').join('');
  }

  async function startVoiceRecording() {
    if (recordingVoice) return;
    recordingVoice = true;
    voiceMs = 0;
    voiceBars = [];
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(stream);
        mediaRecorder.start();
      } catch {
        mediaRecorder = null;
      }
    }
    voiceTimer = setInterval(() => {
      voiceMs += 150;
      const amp = 1 + Math.floor(Math.abs(Math.sin(voiceMs * 0.012) * 5 + Math.random() * 3));
      voiceBars = [...voiceBars.slice(-26), Math.min(7, amp)];
    }, 150);
  }

  async function stopAndSaveVoice() {
    if (!recordingVoice) return;
    recordingVoice = false;
    if (voiceTimer) {
      clearInterval(voiceTimer);
      voiceTimer = null;
    }
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.stop();
      mediaRecorder.stream.getTracks().forEach((t) => t.stop());
      mediaRecorder = null;
    }
    playHankoStampSound();
    await onAddAttachment({
      entry_id: entry.id,
      kind: 'voice_memo',
      side: targetSide,
      title: voiceTitle.trim() || 'Spoken Thought',
      ascii_payload: barsToAscii(voiceBars.length > 0 ? voiceBars : [2, 4, 6, 5, 3, 2]),
      duration_ms: Math.max(1000, voiceMs),
    });
    voiceTitle = '';
    voiceMs = 0;
    onClose();
  }

  function doodleDown(e: PointerEvent) {
    if (!doodleCanvas) return;
    doodleDrawing = true;
    const ctx = doodleCanvas.getContext('2d');
    const rect = doodleCanvas.getBoundingClientRect();
    if (!ctx) return;
    ctx.strokeStyle = doodleInk;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(
      ((e.clientX - rect.left) / rect.width) * doodleCanvas.width,
      ((e.clientY - rect.top) / rect.height) * doodleCanvas.height,
    );
  }

  function doodleMove(e: PointerEvent) {
    if (!doodleDrawing || !doodleCanvas) return;
    const ctx = doodleCanvas.getContext('2d');
    const rect = doodleCanvas.getBoundingClientRect();
    if (!ctx) return;
    ctx.lineTo(
      ((e.clientX - rect.left) / rect.width) * doodleCanvas.width,
      ((e.clientY - rect.top) / rect.height) * doodleCanvas.height,
    );
    ctx.stroke();
  }

  function doodleUp() {
    doodleDrawing = false;
  }

  function clearDoodle() {
    if (!doodleCanvas) return;
    doodleCanvas.getContext('2d')?.clearRect(0, 0, doodleCanvas.width, doodleCanvas.height);
  }

  async function saveDoodleToPage() {
    if (!doodleCanvas) return;
    playHankoStampSound();
    await onAddAttachment({
      entry_id: entry.id,
      kind: 'ink_doodle',
      side: targetSide,
      title: doodleTitle.trim() || 'Dry Brush Sketch',
      blob_ref: doodleCanvas.toDataURL('image/png'),
    });
    clearDoodle();
    doodleTitle = '';
    onClose();
  }

  function toggleSecretFlap() {
    playPaperTurnSound();
    if (entry.sealed_flap !== null) {
      onPatchEntry({ sealed_flap: null });
    } else {
      onPatchEntry({ sealed_flap: 'Folded beneath soft Washi — never indexed in search.' });
    }
  }

  function sealTimeCapsule() {
    playHankoStampSound();
    const unlock = new Date(Date.now() + Math.max(1, capsuleDays) * 86_400_000).toISOString();
    onPatchEntry({ time_capsule_unlock_at: unlock });
    onClose();
  }

  function appendContinuationLeaf() {
    playPaperTurnSound();
    onPatchEntry({
      extra_pages: [...entry.extra_pages, { page_number: entry.extra_pages.length + 1, body: '' }],
    });
    onClose();
  }

  onDestroy(() => {
    if (voiceTimer) clearInterval(voiceTimer);
  });
</script>

{#if open}
  <div class="workshop-scrim" role="presentation" onclick={(e) => e.target === e.currentTarget && onClose()}>
    <div class="workshop-popup" role="dialog" aria-modal="true" aria-label="SUTRA Ink & Stamp Workshop">
      <header class="ws-head">
        <div class="ws-title-group">
          <span class="ws-seal">硯</span>
          <div>
            <h2>Book Workshop</h2>
            <small>Stamp, etch, and tune your volume right on the page</small>
          </div>
        </div>

        <nav class="ws-tabs" aria-label="Workshop sections">
          <button type="button" class={['ws-tab', tab === 'stamps' && 'active']} onclick={() => (tab = 'stamps')}>
            朱 Stamps
          </button>
          <button type="button" class={['ws-tab', tab === 'etch' && 'active']} onclick={() => (tab = 'etch')}>
            貼 Etch &amp; Paste
          </button>
          <button type="button" class={['ws-tab', tab === 'ink' && 'active']} onclick={() => (tab = 'ink')}>
            墨 Paper &amp; Ink
          </button>
          <button type="button" class={['ws-tab', tab === 'rituals' && 'active']} onclick={() => (tab = 'rituals')}>
            火 Rituals
          </button>
        </nav>

        <button type="button" class="ws-close" onclick={onClose} aria-label="Close Workshop">×</button>
      </header>

      <div class="ws-body">
        {#if tab === 'stamps'}
          <div class="ws-stamps-layout">
            <!-- Left column: Shuniku ink dish + Hanko + Vitals + Tags -->
            <div class="ws-col-left">
              <div class="shuniku-row">
                <div class={['shuniku-well', dippingShuniku && 'dipping']}>
                  <div class="shuniku-paste"><span>朱肉</span></div>
                </div>
                <div class="shuniku-desc">
                  <strong>Cinnabar Stamp Paste</strong>
                  <p>Tap any high-render Braille-ASCII woodblock on the right to press it straight onto today's spread.</p>
                </div>
              </div>

              <div class="hanko-grid">
                {#each HANKO_PRESETS as preset (preset.glyph)}
                  <button
                    type="button"
                    class={['hanko-btn', entry.hanko_stamp?.glyph === preset.glyph && 'active']}
                    onclick={() => stampHanko(preset.glyph, preset.caption)}
                  >
                    <span>{preset.glyph}</span>
                    <small>{preset.caption}</small>
                  </button>
                {/each}
              </div>

              <div class="ws-inline">
                <input
                  type="text"
                  maxlength="2"
                  bind:value={customHanko}
                  placeholder="印"
                  class="short-in"
                  aria-label="Custom Hanko character"
                />
                <button
                  type="button"
                  class="ws-btn"
                  onclick={() => {
                    if (customHanko.trim()) {
                      stampHanko(customHanko.trim(), 'Personal');
                      customHanko = '';
                    }
                  }}
                >
                  Stamp Custom Seal
                </button>
              </div>

              <div class="vitals-box">
                <div class="vital-row">
                  <span>Energy ({entry.energy_level ?? 60})</span>
                  <div class="tally-set">
                    {#each [1, 2, 3, 4, 5] as n (n)}
                      <button
                        type="button"
                        class={['tally-btn', (entry.energy_level ?? 60) >= n * 20 && 'lit']}
                        onclick={() => setVitalDrop('energy_level', n)}
                      >
                        {TALLY[n - 1]}
                      </button>
                    {/each}
                  </div>
                </div>
                <div class="vital-row">
                  <span>Calm ({entry.calm_level ?? 60})</span>
                  <div class="tally-set">
                    {#each [1, 2, 3, 4, 5] as n (n)}
                      <button
                        type="button"
                        class={['tally-btn', (entry.calm_level ?? 60) >= n * 20 && 'lit']}
                        onclick={() => setVitalDrop('calm_level', n)}
                      >
                        {TALLY[n - 1]}
                      </button>
                    {/each}
                  </div>
                </div>
              </div>

              <div class="ws-inline">
                <input
                  type="text"
                  bind:value={customEmotionLabel}
                  placeholder="Custom feeling nuance…"
                  onkeydown={(e) => e.key === 'Enter' && addCustomNuance()}
                />
                <button type="button" class="ws-btn" onclick={addCustomNuance}>+ Stamp</button>
              </div>

              <div class="ws-inline">
                <input
                  type="text"
                  bind:value={tagInput}
                  placeholder="Add #tag…"
                  onkeydown={(e) => e.key === 'Enter' && addTag()}
                />
                <button type="button" class="ws-btn" onclick={addTag}>+ Tag</button>
              </div>

              {#if entry.tags.length > 0}
                <div class="ws-tags">
                  {#each entry.tags as tag (tag)}
                    <button type="button" class="ws-tag" onclick={() => removeTag(tag)}>#{tag} ×</button>
                  {/each}
                </div>
              {/if}
            </div>

            <!-- Right column: 8 Ultra-High-Render Dual-Tone Braille-ASCII Woodblock Stamps -->
            <div class="ws-stamp-rack" aria-label="Ultra-High-Render Dual-Tone ASCII Woodblock Stamps">
              {#each stampCatalogBlocks as block (block.item.emotion)}
                <div class={['rack-card', block.activeEmo && 'stamped']}>
                  <button
                    type="button"
                    class="rack-stamp-btn"
                    onclick={() => toggleEmotionStamp(block.item.emotion)}
                    aria-label={`${block.item.label} (${block.item.artworkName})`}
                  >
                    <AsciiStampPlate
                      stamp={block.item.stamp}
                      sealChar={block.item.sealChar}
                      inkColor={palette.inkPrimary}
                      accentColor={palette.vermilion}
                      size="workshop"
                    />
                    <span class="rack-label">{block.item.label} · {block.item.kanji}</span>
                  </button>
                  {#if block.activeEmo}
                    <div class="rack-tally">
                      {#each [1, 2, 3, 4, 5] as p (p)}
                        <button
                          type="button"
                          class={['tally-mark', intensityToPetals(block.activeEmo.intensity) >= p && 'lit']}
                          onclick={() => setEmotionPetals(block.activeIdx, p)}
                        >
                          {TALLY[p - 1]}
                        </button>
                      {/each}
                    </div>
                  {/if}
                </div>
              {/each}
            </div>
          </div>
        {:else if tab === 'etch'}
          <div class="ws-etch-layout">
            <div class="ws-tool-strip">
              <div class="ws-btn-group">
                <button type="button" class={['ws-btn', etchTool === 'photo' && 'primary']} onclick={() => (etchTool = 'photo')}>
                  Photo → ASCII
                </button>
                <button type="button" class={['ws-btn', etchTool === 'fusen' && 'primary']} onclick={() => (etchTool = 'fusen')}>
                  Torn Slip
                </button>
                <button type="button" class={['ws-btn', etchTool === 'voice' && 'primary']} onclick={() => (etchTool = 'voice')}>
                  Voice Wave
                </button>
                <button type="button" class={['ws-btn', etchTool === 'doodle' && 'primary']} onclick={() => (etchTool = 'doodle')}>
                  Dry Brush
                </button>
              </div>
              <div class="ws-btn-group">
                <span class="ws-muted">Page:</span>
                <button type="button" class={['ws-btn', targetSide === 'left_day' && 'primary']} onclick={() => (targetSide = 'left_day')}>
                  Left (Day)
                </button>
                <button type="button" class={['ws-btn', targetSide === 'right_truth' && 'primary']} onclick={() => (targetSide = 'right_truth')}>
                  Right (Truth)
                </button>
              </div>
            </div>

            {#if etchTool === 'photo'}
              <div class="ws-photo-grid">
                <div class="ws-photo-controls">
                  <input type="file" accept="image/png,image/jpeg,image/webp" onchange={handlePhotoFileChange} />
                  <input type="text" bind:value={photoCaption} placeholder="Print caption…" />
                  <select
                    bind:value={photoStyle}
                    onchange={() => {
                      if (lastPhotoBytes) void runPhotoConversion(lastPhotoBytes);
                    }}
                  >
                    <option value="braille_ultra">Braille Ultra (8× Sub-Pixel)</option>
                    <option value="woodblock_atkinson">Woodblock Atkinson Print</option>
                    <option value="sumi_ink_dense">Heavy Sumi Ink Ramp</option>
                    <option value="floyd_steinberg_ink">Floyd-Steinberg Soot Wash</option>
                  </select>
                  <div class="vital-row">
                    <span>Ink Depth</span>
                    <div class="tally-set">
                      {#each [1, 2, 3, 4, 5] as n (n)}
                        <button
                          type="button"
                          class={['tally-btn', photoContrast >= n && 'lit']}
                          onclick={() => {
                            photoContrast = n;
                            if (lastPhotoBytes) void runPhotoConversion(lastPhotoBytes);
                          }}
                        >
                          {TALLY[n - 1]}
                        </button>
                      {/each}
                    </div>
                  </div>
                  <button
                    type="button"
                    class="ws-btn primary"
                    disabled={!photoPreviewText || photoConverting}
                    onclick={() => void pastePhotoPolaroid()}
                  >
                    {photoConverting ? 'Etching Ink…' : 'Paste ASCII Print onto Page'}
                  </button>
                </div>
                <pre class="ws-ascii-preview">{photoPreviewText || 'Choose any PNG / JPEG / WebP image\nto etch it into high-render Sumi-ink ASCII.'}</pre>
              </div>
            {:else if etchTool === 'fusen'}
              <div class="ws-fusen-box">
                <div class="swatch-row">
                  {#each ['ochre', 'blush', 'sage', 'indigo'] as color (color)}
                    <button
                      type="button"
                      class={['swatch', color, fusenColor === color && 'selected']}
                      onclick={() => (fusenColor = color as typeof fusenColor)}
                    >
                      {color}
                    </button>
                  {/each}
                </div>
                <textarea
                  rows="4"
                  bind:value={fusenText}
                  placeholder="Write a margin thought, quote, or reminder..."
                ></textarea>
                <button type="button" class="ws-btn primary" onclick={() => void pinFusenSlip()}>
                  Pin Torn Slip to Page
                </button>
              </div>
            {:else if etchTool === 'voice'}
              <div class="ws-fusen-box">
                <input type="text" bind:value={voiceTitle} placeholder="Title this spoken reflection…" />
                <div class="voice-bars">{barsToAscii(voiceBars)} · {(voiceMs / 1000).toFixed(1)}s</div>
                {#if !recordingVoice}
                  <button type="button" class="ws-btn primary" onclick={() => void startVoiceRecording()}>
                    ● Begin Voice Capture
                  </button>
                {:else}
                  <button type="button" class="ws-btn primary" onclick={() => void stopAndSaveVoice()}>
                    ■ Stop &amp; Stamp Waveform
                  </button>
                {/if}
              </div>
            {:else}
              <div class="ws-fusen-box">
                <div class="ws-inline">
                  <input type="text" bind:value={doodleTitle} placeholder="Sketch title…" />
                  <button type="button" class={['ws-btn', doodleInk === '#211913' && 'primary']} onclick={() => (doodleInk = '#211913')}>Sumi</button>
                  <button type="button" class={['ws-btn', doodleInk === '#a63326' && 'primary']} onclick={() => (doodleInk = '#a63326')}>Cinnabar</button>
                  <button type="button" class="ws-btn" onclick={clearDoodle}>Clear</button>
                </div>
                <canvas
                  bind:this={doodleCanvas}
                  width="540"
                  height="150"
                  class="brush-pad"
                  onpointerdown={doodleDown}
                  onpointermove={doodleMove}
                  onpointerup={doodleUp}
                  onpointerleave={doodleUp}
                ></canvas>
                <button type="button" class="ws-btn primary" onclick={() => void saveDoodleToPage()}>
                  Paste Dry-Brush Sketch onto Page
                </button>
              </div>
            {/if}
          </div>
        {:else if tab === 'ink'}
          <div class="ws-ink-layout">
            <div class="ws-palette-col">
              <span class="ws-kicker">SOFT PAPER PALETTE</span>
              {#each themeList as item (item.id)}
                <button
                  type="button"
                  class={['pal-btn', activeTheme === item.id && 'selected']}
                  onclick={() => onChangeTheme(item.id)}
                >
                  <span class="pal-chip" style="background: {item.paperBase}; color: {item.inkPrimary}; border-color: {item.vermilion};">
                    {item.kanji}
                  </span>
                  <span class="pal-info">
                    <strong>{item.name}</strong>
                    <small>{item.tagline}</small>
                  </span>
                </button>
              {/each}
            </div>

            <div class="ws-gallery-col">
              <div class="ws-gallery-head">
                <span class="ws-kicker">LIVING HIGH-RENDER ASCII GALLERY</span>
                <div class="ws-btn-group" role="group" aria-label="Gallery ASCII Mode">
                  <button type="button" class={['ws-btn', asciiMode === 'braille' && 'primary']} onclick={() => onChangeAsciiMode('braille')}>
                    Braille 8×
                  </button>
                  <button type="button" class={['ws-btn', asciiMode === 'directional' && 'primary']} onclick={() => onChangeAsciiMode('directional')}>
                    ASCII
                  </button>
                  <button type="button" class={['ws-btn', asciiMode === 'kanji' && 'primary']} onclick={() => onChangeAsciiMode('kanji')}>
                    漢字 Wash
                  </button>
                </div>
              </div>

              <div class="ws-gallery-canvas">
                <SumiAsciiCanvas
                  scene={previewScene}
                  theme={activeTheme}
                  mode={asciiMode}
                  intensity={0.86}
                  densityScale={1.08}
                  ariaLabel="Workshop gallery ASCII preview"
                />
              </div>

              <div class="ws-scene-grid">
                {#each sceneList as sc (sc.id)}
                  <button
                    type="button"
                    class={['sc-btn', previewScene === sc.id && 'selected']}
                    onclick={() => (previewScene = sc.id)}
                  >
                    <span>{sc.kanji}</span> {sc.name}
                  </button>
                {/each}
              </div>
            </div>
          </div>
        {:else}
          <div class="ws-rituals-grid">
            <div class="ritual-card">
              <strong>封 Folded Secret Flap</strong>
              <p>Add a tucked paper crease on the right page — excluded from local FTS5 search.</p>
              <button type="button" class="ws-btn" onclick={toggleSecretFlap}>
                {entry.sealed_flap !== null ? 'Remove Folded Flap' : 'Fold Secret Flap'}
              </button>
            </div>
            <div class="ritual-card">
              <strong>時 Time Capsule Seal</strong>
              <p>Seal this spread closed until a future day arrives.</p>
              <div class="ws-inline">
                <button type="button" class={['ws-btn', capsuleDays === 7 && 'primary']} onclick={() => (capsuleDays = 7)}>7d</button>
                <button type="button" class={['ws-btn', capsuleDays === 30 && 'primary']} onclick={() => (capsuleDays = 30)}>30d</button>
                <button type="button" class={['ws-btn', capsuleDays === 365 && 'primary']} onclick={() => (capsuleDays = 365)}>1y</button>
                <button type="button" class="ws-btn primary" onclick={sealTimeCapsule}>Seal Leaf</button>
              </div>
            </div>
            <div class="ritual-card">
              <strong>葉 Stitch Overflow Leaf</strong>
              <p>Bind an extra continuation leaf into today's spread ({entry.extra_pages.length} stitched).</p>
              <button type="button" class="ws-btn" onclick={appendContinuationLeaf}>＋ Stitch Overflow Leaf</button>
            </div>
            <div class="ritual-card burn">
              <strong>火 Impermanence Burn Ritual</strong>
              <p>Offer this folio to ash with optional hard cryptographic wipe from SQLite.</p>
              <label class="wipe-check">
                <input type="checkbox" bind:checked={burnHardWipe} />
                <span>Hard wipe text from SQLite</span>
              </label>
              <button type="button" class="ws-btn primary" onclick={() => void onBurnEntry(entry.id, burnHardWipe)}>
                Burn This Spread
              </button>
            </div>
          </div>
        {/if}
      </div>
    </div>
  </div>
{/if}

<style>
  .workshop-scrim {
    position: fixed;
    inset: 0;
    z-index: 40;
    background: rgba(20, 14, 9, 0.24);
    display: flex;
    align-items: flex-end;
    justify-content: center;
    padding: 20px 26px 24px;
    animation: fadeIn 0.18s ease-out;
  }

  @keyframes fadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }

  .workshop-popup {
    width: min(940px, 94vw);
    max-height: min(500px, 68vh);
    background-color: #f4ecdc;
    background-image: url('/assets/materials/soft_washi_albedo.jpg');
    background-size: cover;
    border: 1.5px solid #473322;
    border-radius: 6px;
    box-shadow:
      0 24px 60px rgba(14, 9, 5, 0.44),
      0 0 0 1px rgba(255, 248, 234, 0.45) inset;
    color: #211913;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    animation: popRise 0.22s cubic-bezier(0.22, 1, 0.36, 1);
  }

  @keyframes popRise {
    from { opacity: 0; transform: translate3d(0, 18px, 0) scale(0.985); }
    to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
  }

  .ws-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 11px 16px;
    background: linear-gradient(180deg, rgba(64, 46, 30, 0.1), rgba(64, 46, 30, 0.03));
    border-bottom: 1px solid rgba(58, 42, 26, 0.22);
  }

  .ws-title-group {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .ws-seal {
    width: 30px;
    height: 30px;
    background: #a63326;
    color: #f8eedb;
    font-family: var(--font-brush);
    font-size: 1rem;
    display: grid;
    place-items: center;
    border-radius: 3px;
  }

  .ws-title-group h2 {
    margin: 0;
    font-family: var(--font-brush);
    font-size: 1.08rem;
    font-weight: 400;
  }

  .ws-title-group small {
    display: block;
    font-size: 0.68rem;
    color: #5e4b38;
  }

  .ws-tabs {
    display: flex;
    gap: 6px;
  }

  .ws-tab {
    background: rgba(255, 250, 238, 0.64);
    border: 1px solid rgba(56, 40, 26, 0.28);
    border-radius: 3px;
    padding: 5px 12px;
    font-family: var(--font-brush);
    font-size: 0.8rem;
    color: #3a2b1e;
    cursor: pointer;
    transition: background 0.14s ease, border-color 0.14s ease;
  }

  .ws-tab.active {
    background: #2b1f16;
    color: #f6ebd6;
    border-color: #2b1f16;
  }

  .ws-close {
    width: 28px;
    height: 28px;
    border: 1px solid rgba(56, 40, 26, 0.28);
    border-radius: 3px;
    background: rgba(255, 250, 238, 0.72);
    color: #2b1f16;
    font-size: 1rem;
    cursor: pointer;
  }

  .ws-close:hover { background: #a63326; color: #fff; border-color: #a63326; }

  .ws-body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 14px 16px;
  }

  /* Stamps Tab */
  .ws-stamps-layout {
    display: grid;
    grid-template-columns: 270px 1fr;
    gap: 16px;
    align-items: start;
  }

  .ws-col-left {
    display: flex;
    flex-direction: column;
    gap: 9px;
  }

  .shuniku-row {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .shuniku-well {
    width: 50px;
    height: 50px;
    border-radius: 50%;
    padding: 4px;
    background: radial-gradient(circle at 35% 30%, #e4d8be, #b29f7e 78%, #68543d);
    border: 1.4px solid #3c2a1b;
    flex-shrink: 0;
    transition: transform 0.15s ease;
  }

  .shuniku-well.dipping { transform: scale(0.9); }

  .shuniku-paste {
    width: 100%;
    height: 100%;
    border-radius: 50%;
    background: radial-gradient(circle at 36% 32%, #ca4436, #99271d 70%, #63160f);
    display: grid;
    place-items: center;
    color: #f8ecd6;
    font-family: var(--font-brush);
    font-size: 0.72rem;
  }

  .shuniku-desc strong { font-family: var(--font-brush); font-size: 0.86rem; }
  .shuniku-desc p { margin: 2px 0 0; font-size: 0.68rem; color: #5b4836; line-height: 1.32; }

  .hanko-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 5px;
  }

  .hanko-btn {
    background: rgba(255, 250, 240, 0.7);
    border: 1px solid rgba(166, 51, 38, 0.45);
    border-radius: 3px;
    color: #a63326;
    padding: 4px 2px;
    display: flex;
    flex-direction: column;
    align-items: center;
    cursor: pointer;
  }

  .hanko-btn span { font-family: var(--font-brush); font-size: 0.96rem; }
  .hanko-btn small { font-size: 0.54rem; color: #68533f; }
  .hanko-btn.active { background: #a63326; color: #f8eedb; }
  .hanko-btn.active small { color: #f8eedb; }

  .vitals-box {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 6px 0;
    border-top: 1px dashed rgba(56, 40, 26, 0.22);
    border-bottom: 1px dashed rgba(56, 40, 26, 0.22);
  }

  .vital-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 0.72rem;
  }

  .tally-set { display: flex; gap: 3px; }

  .tally-btn {
    width: 22px;
    height: 20px;
    border: 1px solid rgba(56, 40, 26, 0.34);
    border-radius: 2px;
    background: transparent;
    color: #5e4b38;
    font-family: var(--font-brush);
    font-size: 0.72rem;
    cursor: pointer;
  }

  .tally-btn.lit { background: #2b1f16; color: #f6ebd6; border-color: #2b1f16; }

  .ws-stamp-rack {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
  }

  .rack-card {
    background: rgba(255, 250, 240, 0.52);
    border: 1px solid rgba(56, 40, 26, 0.24);
    border-radius: 4px;
    padding: 6px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    transition: border-color 0.14s ease, transform 0.14s ease;
  }

  .rack-card:hover { transform: translateY(-2px); border-color: rgba(166, 51, 38, 0.55); }
  .rack-card.stamped { border-color: #a63326; background: rgba(166, 51, 38, 0.08); }

  .rack-stamp-btn {
    appearance: none;
    background: none;
    border: none;
    padding: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    cursor: pointer;
    color: inherit;
  }

  .rack-label { font-family: var(--font-brush); font-size: 0.72rem; }
  .rack-tally { display: flex; gap: 2px; }

  .tally-mark {
    border: none;
    background: transparent;
    color: rgba(166, 51, 38, 0.3);
    font-family: var(--font-brush);
    font-size: 0.64rem;
    cursor: pointer;
    padding: 0 2px;
  }

  .tally-mark.lit { color: #a63326; font-weight: 700; }

  .ws-inline { display: flex; gap: 6px; align-items: center; }

  .workshop-popup input[type='text'],
  .workshop-popup select,
  .workshop-popup textarea {
    flex: 1;
    min-width: 0;
    background: rgba(255, 252, 244, 0.84);
    border: 1px solid rgba(56, 40, 26, 0.34);
    border-radius: 3px;
    color: #211913;
    padding: 5px 8px;
    font-family: var(--font-serif);
    font-size: 0.76rem;
    user-select: text;
  }

  .short-in { max-width: 44px; text-align: center; }

  .ws-btn {
    background: rgba(255, 250, 240, 0.78);
    border: 1px solid rgba(56, 40, 26, 0.36);
    border-radius: 3px;
    color: #211913;
    padding: 5px 10px;
    font-family: var(--font-brush);
    font-size: 0.74rem;
    cursor: pointer;
    white-space: nowrap;
  }

  .ws-btn.primary { background: #2b1f16; color: #f6ebd6; border-color: #2b1f16; }
  .ws-btn:disabled { opacity: 0.42; cursor: default; }

  .ws-tags { display: flex; gap: 4px; flex-wrap: wrap; }
  .ws-tag {
    background: rgba(56, 40, 26, 0.08);
    border: 1px solid rgba(56, 40, 26, 0.24);
    border-radius: 3px;
    font-family: var(--font-mono);
    font-size: 0.62rem;
    padding: 2px 6px;
    cursor: pointer;
  }

  /* Etch Tab */
  .ws-etch-layout { display: flex; flex-direction: column; gap: 10px; }
  .ws-tool-strip { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; }
  .ws-btn-group { display: flex; gap: 5px; align-items: center; }
  .ws-muted { font-size: 0.72rem; color: #63503d; }

  .ws-photo-grid { display: grid; grid-template-columns: 280px 1fr; gap: 12px; align-items: stretch; }
  .ws-photo-controls { display: flex; flex-direction: column; gap: 8px; }
  .ws-ascii-preview {
    margin: 0;
    min-height: 170px;
    max-height: 240px;
    overflow: auto;
    padding: 10px;
    background: rgba(255, 251, 242, 0.8);
    border: 1px solid rgba(56, 40, 26, 0.36);
    border-radius: 3px;
    font-family: var(--font-mono);
    font-size: 0.5rem;
    line-height: 1.02;
  }

  .ws-fusen-box { display: flex; flex-direction: column; gap: 8px; }
  .swatch-row { display: flex; gap: 6px; }
  .swatch { padding: 4px 10px; border: 1px solid rgba(56, 40, 26, 0.35); border-radius: 3px; font-size: 0.72rem; text-transform: capitalize; cursor: pointer; }
  .swatch.ochre { background: #ebd7ad; }
  .swatch.blush { background: #e8c7be; }
  .swatch.sage { background: #d2dcc4; }
  .swatch.indigo { background: #cad4de; }
  .swatch.selected { outline: 2px solid #a63326; }

  .voice-bars { font-family: var(--font-mono); font-size: 1.1rem; letter-spacing: 0.12em; color: #a63326; padding: 12px; border: 1px solid rgba(56, 40, 26, 0.3); text-align: center; }
  .brush-pad { width: 100%; height: 150px; background: rgba(255, 251, 242, 0.86); border: 1px solid #3b2a1c; border-radius: 3px; cursor: crosshair; }

  /* Ink & Palette Tab */
  .ws-ink-layout { display: grid; grid-template-columns: 310px 1fr; gap: 16px; }
  .ws-palette-col, .ws-gallery-col { display: flex; flex-direction: column; gap: 7px; }
  .ws-kicker { font-family: var(--font-mono); font-size: 0.58rem; letter-spacing: 0.14em; color: #6b5642; }

  .pal-btn {
    text-align: left;
    background: rgba(255, 251, 242, 0.64);
    border: 1px solid rgba(56, 40, 26, 0.25);
    border-radius: 4px;
    padding: 7px 9px;
    display: flex;
    align-items: center;
    gap: 10px;
    cursor: pointer;
    color: inherit;
  }

  .pal-btn.selected { border-color: #a63326; background: rgba(166, 51, 38, 0.08); }

  .pal-chip {
    width: 54px;
    height: 36px;
    border: 1.4px solid;
    border-radius: 3px;
    display: grid;
    place-items: center;
    font-family: var(--font-brush);
    font-size: 0.82rem;
    flex-shrink: 0;
  }

  .pal-info { display: flex; flex-direction: column; }
  .pal-info strong { font-family: var(--font-brush); font-size: 0.9rem; font-weight: 400; }
  .pal-info small { font-size: 0.66rem; color: #5f4c39; }

  .ws-gallery-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .ws-gallery-canvas { height: 176px; border: 1px solid rgba(56, 40, 26, 0.34); border-radius: 3px; overflow: hidden; }
  .ws-scene-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px; }

  .sc-btn {
    text-align: left;
    background: rgba(255, 251, 242, 0.68);
    border: 1px solid rgba(56, 40, 26, 0.26);
    border-radius: 3px;
    padding: 5px 7px;
    font-size: 0.7rem;
    cursor: pointer;
    color: inherit;
  }

  .sc-btn.selected { border-color: #a63326; color: #a63326; font-weight: 700; }

  /* Rituals Tab */
  .ws-rituals-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .ritual-card {
    background: rgba(255, 251, 242, 0.62);
    border: 1px solid rgba(56, 40, 26, 0.26);
    border-radius: 4px;
    padding: 11px 12px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .ritual-card.burn { border-color: rgba(166, 51, 38, 0.55); }
  .ritual-card strong { font-family: var(--font-brush); font-size: 0.92rem; }
  .ritual-card p { margin: 0; font-size: 0.72rem; color: #5e4b38; line-height: 1.38; }
  .wipe-check { display: flex; align-items: center; gap: 6px; font-size: 0.72rem; accent-color: #a63326; }
</style>
