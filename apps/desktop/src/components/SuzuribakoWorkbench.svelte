<script lang="ts">
  /**
   * Shiori-Grade Translucent Shoji Suzuribako Stamp & Calligraphy Box.
   *
   * Matches Shiori's exact `.shoji-panel` aesthetic while displaying Curated Fine-Art Edo Medallions,
   * the round ceramic Shuniku red stamp-paste dish, carved Hanko chops, tappable ink-stone drops
   * (zero HTML range sliders!), Photo->ASCII studio, Tanzaku slips, Voice Scroll, Sumi Brush, and Burn Ritual.
   */

  import { onDestroy } from 'svelte';
  import {
    convertPhotoToAscii,
    type AddAttachmentRequest,
    type AsciiPhotoStyle,
    type EmotionKind,
    type SpreadEntry,
    type SpreadSide,
  } from '../lib/bridge';
  import { playHankoStampSound, playPaperTurnSound } from '../lib/edoAudio';
  import {
    EDO_FEELING_STAMPS,
    intensityToPetals,
    petalsToIntensity,
    stampForEmotion,
  } from '../lib/edoStamps';
  import type { AsciiRenderMode } from '../lib/gpuAsciiEngine';
  import { magnetic, triggerSquash } from '../lib/sutraMotion';
  import HankoSeal from './HankoSeal.svelte';

  interface Props {
    entry: SpreadEntry;
    asciiMode: AsciiRenderMode;
    isOpen: boolean;
    activeSection: 'stamps' | 'artifacts' | 'rituals';
    onToggleOpen: (section?: 'stamps' | 'artifacts' | 'rituals') => void;
    onChangeAsciiMode: (mode: AsciiRenderMode) => void;
    onPatchEntry: (patch: Partial<SpreadEntry>) => void;
    onAddAttachment: (req: AddAttachmentRequest) => Promise<void>;
    onBurnEntry: (entryId: string, hardWipe: boolean) => Promise<void>;
    onStampFx?: (label: string) => void;
  }

  let {
    entry,
    asciiMode,
    isOpen,
    activeSection,
    onToggleOpen,
    onChangeAsciiMode,
    onPatchEntry,
    onAddAttachment,
    onBurnEntry,
    onStampFx,
  }: Props = $props();

  let shunikuEl: HTMLDivElement | undefined = $state();
  let customEmotionLabel = $state('');
  let tagInput = $state('');

  let artifactTab = $state<'photo' | 'fusen' | 'voice' | 'doodle'>('photo');
  let targetSide = $state<SpreadSide>('left_day');

  let photoStyle = $state<AsciiPhotoStyle>('braille_ultra');
  let photoContrastLevel = $state(3);
  let photoCaption = $state('');
  let photoPreviewText = $state('');
  let photoConverting = $state(false);
  let lastPhotoBytes = $state<Uint8Array | null>(null);

  let fusenText = $state('');
  let fusenColor = $state<'ochre' | 'sage' | 'blush' | 'indigo'>('blush');

  let recordingVoice = $state(false);
  let voiceTitle = $state('');
  let voiceBars = $state<number[]>([2, 4, 6, 3, 5, 7, 4, 2, 5, 6, 3, 4]);
  let voiceMs = $state(0);
  let voiceTimer: ReturnType<typeof setInterval> | null = null;
  let mediaRecorder: MediaRecorder | null = null;

  let doodleCanvas: HTMLCanvasElement | undefined = $state();
  let doodleDrawing = false;
  let doodleInk = $state<'#221c17' | '#b53a2d' | '#2e4c54'>('#221c17');
  let doodleTitle = $state('');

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
  let customHanko = $state('');
  let capsuleDays = $state(7);
  let burnHardWipe = $state(true);

  const stampBlocks = $derived(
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
    triggerSquash(shunikuEl);
    playHankoStampSound();
  }

  function toggleEmotionStamp(kind: EmotionKind) {
    dipShuniku();
    const exists = entry.emotions.findIndex((e) => e.kind === kind);
    if (exists >= 0) {
      onPatchEntry({ emotions: entry.emotions.filter((_, idx) => idx !== exists) });
    } else {
      onPatchEntry({ emotions: [...entry.emotions, { kind, label: null, intensity: 80 }] });
      onStampFx?.(stampForEmotion(kind).artworkName);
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
    onStampFx?.(trimmed);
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

  function stampHanko(glyph: string, caption: string) {
    dipShuniku();
    onPatchEntry({
      hanko_stamp: {
        glyph,
        caption,
        stamped_at: new Date().toISOString(),
      },
    });
    onStampFx?.(`${glyph} Seal`);
  }

  async function runPhotoConversion(bytes: Uint8Array) {
    photoConverting = true;
    try {
      const contrast = 0.7 + photoContrastLevel * 0.24;
      const result = await convertPhotoToAscii(bytes, {
        width: 56,
        style: photoStyle,
        invert: false,
        contrast,
        brightness: 0,
        edge_boost: 0.4,
        char_aspect: 0.5,
      });
      photoPreviewText = result.lines.join('\n');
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
      title: photoCaption.trim() || 'Woodblock Photo Print',
      ascii_payload: photoPreviewText,
    });
    photoPreviewText = '';
    photoCaption = '';
    lastPhotoBytes = null;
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
      voiceBars = [...voiceBars.slice(-27), Math.min(7, amp)];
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
      title: voiceTitle.trim() || 'Spoken Memory',
      ascii_payload: barsToAscii(voiceBars.length > 0 ? voiceBars : [2, 4, 6, 5, 3, 2]),
      duration_ms: Math.max(1000, voiceMs),
    });
    voiceTitle = '';
    voiceMs = 0;
  }

  function doodleDown(e: PointerEvent) {
    if (!doodleCanvas) return;
    doodleDrawing = true;
    const ctx = doodleCanvas.getContext('2d');
    const rect = doodleCanvas.getBoundingClientRect();
    if (!ctx) return;
    ctx.strokeStyle = doodleInk;
    ctx.lineWidth = 2.8;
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
      title: doodleTitle.trim() || 'Sumi Brush Sketch',
      blob_ref: doodleCanvas.toDataURL('image/png'),
    });
    clearDoodle();
    doodleTitle = '';
  }

  function toggleSecretFlap() {
    playPaperTurnSound();
    if (entry.sealed_flap !== null) {
      onPatchEntry({ sealed_flap: null });
    } else {
      onPatchEntry({ sealed_flap: 'Tucked beneath folded Washi — never indexed in search.' });
    }
  }

  function sealTimeCapsule() {
    playHankoStampSound();
    const unlock = new Date(Date.now() + Math.max(1, capsuleDays) * 86_400_000).toISOString();
    onPatchEntry({ time_capsule_unlock_at: unlock });
  }

  function appendContinuationLeaf() {
    playPaperTurnSound();
    onPatchEntry({
      extra_pages: [...entry.extra_pages, { page_number: entry.extra_pages.length + 1, body: '' }],
    });
  }

  onDestroy(() => {
    if (voiceTimer) clearInterval(voiceTimer);
  });
</script>

<div class="suzuribako-dock">
  {#if isOpen}
    <section class="shoji-suzuribako" aria-label="Suzuribako Edo Medallion & Calligraphy Box">
      <header class="shoji-ribbon">
        <div class="box-tabs">
          <button
            type="button"
            class={['box-tab', activeSection === 'stamps' && 'active']}
            onclick={() => onToggleOpen('stamps')}
          >
            <span class="tab-kanji">朱</span> Medallions &amp; Seals
          </button>
          <button
            type="button"
            class={['box-tab', activeSection === 'artifacts' && 'active']}
            onclick={() => onToggleOpen('artifacts')}
          >
            <span class="tab-kanji">貼</span> Photo · Tanzaku · Brush · Voice
          </button>
          <button
            type="button"
            class={['box-tab', activeSection === 'rituals' && 'active']}
            onclick={() => onToggleOpen('rituals')}
          >
            <span class="tab-kanji">印</span> Flap · Capsule · Burn
          </button>
        </div>

        <button type="button" class="lid-close" onclick={() => onToggleOpen()}>
          Close ×
        </button>
      </header>

      <div class="shoji-body">
        {#if activeSection === 'stamps'}
          <div class="medallion-studio">
            <!-- Left Column: Round Ceramic Shuniku Ink Dish + Carved Hanko Chops + Vitality Drops -->
            <div class="shuniku-well-col">
              <div class="shuniku-dish" bind:this={shunikuEl} title="Shuniku Vermilion Stamp Paste">
                <div class="shuniku-rim">
                  <div class="shuniku-paste">
                    <span>朱肉</span>
                  </div>
                </div>
                <small>Tap any medallion to dip &amp; stamp onto Washi</small>
              </div>

              <div class="hanko-mini-rack">
                {#each HANKO_PRESETS as preset (preset.glyph)}
                  <button
                    type="button"
                    class={['hanko-chip', entry.hanko_stamp?.glyph === preset.glyph && 'active']}
                    onclick={() => stampHanko(preset.glyph, preset.caption)}
                    title={`Stamp ${preset.caption}`}
                  >
                    {preset.glyph}
                  </button>
                {/each}
              </div>

              <div class="custom-hanko-row">
                <input
                  type="text"
                  maxlength="2"
                  bind:value={customHanko}
                  placeholder="印"
                  class="kanji-in"
                  aria-label="Custom Hanko character"
                />
                <button
                  type="button"
                  class="shoji-mini-btn"
                  onclick={() => {
                    if (customHanko.trim()) {
                      stampHanko(customHanko.trim(), 'Personal');
                      customHanko = '';
                    }
                  }}
                >
                  Stamp Seal
                </button>
              </div>

              <div class="vital-drops">
                <div class="drop-row">
                  <span>Energy</span>
                  <div class="drops">
                    {#each [1, 2, 3, 4, 5] as n (n)}
                      <button
                        type="button"
                        class={['ink-drop', (entry.energy_level ?? 60) >= n * 20 && 'filled']}
                        onclick={() => setVitalDrop('energy_level', n)}
                        aria-label={`Set energy ${n * 20}%`}
                      ></button>
                    {/each}
                  </div>
                </div>
                <div class="drop-row">
                  <span>Calm</span>
                  <div class="drops">
                    {#each [1, 2, 3, 4, 5] as n (n)}
                      <button
                        type="button"
                        class={['ink-drop calm', (entry.calm_level ?? 60) >= n * 20 && 'filled']}
                        onclick={() => setVitalDrop('calm_level', n)}
                        aria-label={`Set calm ${n * 20}%`}
                      ></button>
                    {/each}
                  </div>
                </div>
              </div>
            </div>

            <!-- Right Column: 8 Curated Fine-Art Edo Ink-Wash Medallion Cards -->
            <div class="medallion-rack-col">
              <div class="medallion-grid">
                {#each stampBlocks as block (block.item.emotion)}
                  <div class={['medallion-card', block.activeEmo && 'stamped']}>
                    <button
                      type="button"
                      class="medallion-btn"
                      onclick={() => toggleEmotionStamp(block.item.emotion)}
                      aria-label={`${block.item.label} (${block.item.artworkName})`}
                    >
                      <div class="medallion-thumb">
                        <img src={block.item.medallionUrl} alt={block.item.artworkName} loading="eager" />
                      </div>
                      <div class="medallion-meta">
                        <span class="m-label">{block.item.label}</span>
                        <span class="m-sub">{block.item.kanji} · {block.item.artworkName}</span>
                      </div>
                    </button>
                    {#if block.activeEmo}
                      <div class="petal-meter" aria-label={`${block.item.label} weight`}>
                        {#each [1, 2, 3, 4, 5] as p (p)}
                          <button
                            type="button"
                            class={['petal-dot', intensityToPetals(block.activeEmo.intensity) >= p && 'lit']}
                            onclick={() => setEmotionPetals(block.activeIdx, p)}
                            title={`${p * 20}%`}
                            aria-label={`${block.item.label} ${p * 20}%`}
                          ></button>
                        {/each}
                      </div>
                    {/if}
                  </div>
                {/each}
              </div>

              <div class="nuance-tag-row">
                <div class="inline-field">
                  <input
                    type="text"
                    bind:value={customEmotionLabel}
                    placeholder="Stamp custom feeling nuance…"
                    onkeydown={(e) => e.key === 'Enter' && addCustomNuance()}
                  />
                  <button type="button" class="shoji-mini-btn" onclick={addCustomNuance}>+ Stamp</button>
                </div>
                <div class="inline-field">
                  <input
                    type="text"
                    bind:value={tagInput}
                    placeholder="Add #tag…"
                    onkeydown={(e) => e.key === 'Enter' && addTag()}
                  />
                  <button type="button" class="shoji-mini-btn" onclick={addTag}>+ Tag</button>
                </div>
                {#if entry.tags.length > 0}
                  <div class="tags-strip">
                    {#each entry.tags as tag (tag)}
                      <button type="button" class="tag-slip" onclick={() => removeTag(tag)}>
                        #{tag} ×
                      </button>
                    {/each}
                  </div>
                {/if}
              </div>
            </div>
          </div>
        {:else if activeSection === 'artifacts'}
          <div class="artifact-workspace">
            <div class="artifact-bar">
              <div class="sub-pills">
                <button type="button" class={['sub-pill', artifactTab === 'photo' && 'active']} onclick={() => (artifactTab = 'photo')}>
                  Photo → ASCII Print
                </button>
                <button type="button" class={['sub-pill', artifactTab === 'fusen' && 'active']} onclick={() => (artifactTab = 'fusen')}>
                  Tanzaku Note Slip
                </button>
                <button type="button" class={['sub-pill', artifactTab === 'voice' && 'active']} onclick={() => (artifactTab = 'voice')}>
                  Voice Scroll
                </button>
                <button type="button" class={['sub-pill', artifactTab === 'doodle' && 'active']} onclick={() => (artifactTab = 'doodle')}>
                  Sumi Brush
                </button>
              </div>
              <div class="side-choice">
                <span>Place on:</span>
                <button type="button" class={['shoji-mini-btn', targetSide === 'left_day' && 'selected']} onclick={() => (targetSide = 'left_day')}>
                  Left (Day)
                </button>
                <button type="button" class={['shoji-mini-btn', targetSide === 'right_truth' && 'selected']} onclick={() => (targetSide = 'right_truth')}>
                  Right (Truth)
                </button>
              </div>
            </div>

            {#if artifactTab === 'photo'}
              <div class="photo-grid">
                <div class="photo-left">
                  <input type="file" accept="image/png,image/jpeg,image/webp" onchange={handlePhotoFileChange} />
                  <input type="text" bind:value={photoCaption} placeholder="Washi Polaroid caption…" />
                  <select
                    bind:value={photoStyle}
                    onchange={() => {
                      if (lastPhotoBytes) void runPhotoConversion(lastPhotoBytes);
                    }}
                  >
                    <option value="braille_ultra">Braille Ultra (8× Density)</option>
                    <option value="woodblock_atkinson">Woodblock Atkinson Print</option>
                    <option value="sumi_ink_dense">Dense Sumi Ink Ramp</option>
                    <option value="floyd_steinberg_ink">Floyd-Steinberg Wash</option>
                  </select>
                  <div class="drop-row">
                    <span>Ink Depth</span>
                    <div class="drops">
                      {#each [1, 2, 3, 4, 5] as n (n)}
                        <button
                          type="button"
                          class={['ink-drop', photoContrastLevel >= n && 'filled']}
                          onclick={() => {
                            photoContrastLevel = n;
                            if (lastPhotoBytes) void runPhotoConversion(lastPhotoBytes);
                          }}
                          aria-label={`Ink depth ${n}`}
                        ></button>
                      {/each}
                    </div>
                  </div>
                  <button
                    type="button"
                    class="accent-stamp-btn"
                    disabled={!photoPreviewText || photoConverting}
                    onclick={() => void pastePhotoPolaroid()}
                  >
                    {photoConverting ? 'Developing Ink…' : 'Tape ASCII Polaroid onto Page'}
                  </button>
                </div>
                <pre class="ascii-paper-preview">{photoPreviewText || 'Choose any PNG / JPEG / WebP photo\nto etch into Sumi-ink ASCII art.'}</pre>
              </div>
            {:else if artifactTab === 'fusen'}
              <div class="fusen-grid">
                <div class="swatch-row">
                  {#each ['blush', 'ochre', 'sage', 'indigo'] as color (color)}
                    <button
                      type="button"
                      class={['tanzaku-swatch', color, fusenColor === color && 'selected']}
                      onclick={() => (fusenColor = color as typeof fusenColor)}
                    >
                      {color}
                    </button>
                  {/each}
                </div>
                <textarea
                  rows="3"
                  bind:value={fusenText}
                  placeholder="Write a margin thought, quote, or reminder..."
                ></textarea>
                <button type="button" class="accent-stamp-btn" onclick={() => void pinFusenSlip()}>
                  Pin Tanzaku Slip to Page
                </button>
              </div>
            {:else if artifactTab === 'voice'}
              <div class="voice-grid">
                <input type="text" bind:value={voiceTitle} placeholder="Title this voice reflection…" />
                <div class="waveform-strip">{barsToAscii(voiceBars)} · {(voiceMs / 1000).toFixed(1)}s</div>
                {#if !recordingVoice}
                  <button type="button" class="accent-stamp-btn" onclick={() => void startVoiceRecording()}>
                    ● Record Spoken Thought
                  </button>
                {:else}
                  <button type="button" class="accent-stamp-btn" onclick={() => void stopAndSaveVoice()}>
                    ■ Stop &amp; Paste Waveform
                  </button>
                {/if}
              </div>
            {:else}
              <div class="brush-grid">
                <div class="brush-bar">
                  <input type="text" bind:value={doodleTitle} placeholder="Sketch title…" />
                  <button type="button" class={['shoji-mini-btn', doodleInk === '#221c17' && 'selected']} onclick={() => (doodleInk = '#221c17')}>Sumi</button>
                  <button type="button" class={['shoji-mini-btn', doodleInk === '#b53a2d' && 'selected']} onclick={() => (doodleInk = '#b53a2d')}>Cinnabar</button>
                  <button type="button" class={['shoji-mini-btn', doodleInk === '#2e4c54' && 'selected']} onclick={() => (doodleInk = '#2e4c54')}>Aizome</button>
                  <button type="button" class="shoji-mini-btn" onclick={clearDoodle}>Clear</button>
                  <button type="button" class="accent-stamp-btn" onclick={() => void saveDoodleToPage()}>Paste Sketch</button>
                </div>
                <canvas
                  bind:this={doodleCanvas}
                  width="680"
                  height="130"
                  class="brush-washi-pad"
                  onpointerdown={doodleDown}
                  onpointermove={doodleMove}
                  onpointerup={doodleUp}
                  onpointerleave={doodleUp}
                ></canvas>
              </div>
            {/if}
          </div>
        {:else}
          <div class="ritual-workspace">
            <div class="ritual-box">
              <div class="ritual-head">
                <strong>封 Folded Secret Flap</strong>
                <HankoSeal glyph={entry.hanko_stamp?.glyph ?? '封'} size={34} />
              </div>
              <p>A hidden mulberry crease on the right page excluded from FTS5 search.</p>
              <button type="button" class="shoji-mini-btn" onclick={toggleSecretFlap}>
                {entry.sealed_flap !== null ? 'Remove Flap' : 'Add Folded Flap'}
              </button>
            </div>

            <div class="ritual-box">
              <strong>時 Time Capsule Lock</strong>
              <p>Seal this spread closed until a future date arrives.</p>
              <div class="inline-field">
                <button type="button" class={['shoji-mini-btn', capsuleDays === 7 && 'selected']} onclick={() => (capsuleDays = 7)}>7d</button>
                <button type="button" class={['shoji-mini-btn', capsuleDays === 30 && 'selected']} onclick={() => (capsuleDays = 30)}>30d</button>
                <button type="button" class={['shoji-mini-btn', capsuleDays === 365 && 'selected']} onclick={() => (capsuleDays = 365)}>1y</button>
                <button type="button" class="accent-stamp-btn" onclick={sealTimeCapsule}>Seal</button>
              </div>
            </div>

            <div class="ritual-box">
              <strong>葉 Continuation Leaf</strong>
              <p>Stitch an extra overflow sheet into this spread for longer days.</p>
              <button type="button" class="shoji-mini-btn" onclick={appendContinuationLeaf}>
                ＋ Stitch Leaf ({entry.extra_pages.length})
              </button>
            </div>

            <div class="ritual-box burn">
              <strong>火 Impermanence Burn</strong>
              <p>Let this spread turn to ash with optional cryptographic wipe.</p>
              <label class="wipe-toggle">
                <input type="checkbox" bind:checked={burnHardWipe} />
                <span>Hard wipe text</span>
              </label>
              <button
                type="button"
                class="accent-stamp-btn"
                onclick={() => void onBurnEntry(entry.id, burnHardWipe)}
              >
                Burn Spread
              </button>
            </div>
          </div>
        {/if}
      </div>
    </section>
  {/if}

  <!-- Sleek Floating Shoji Action Bar (Shiori Sanctuary Craft!) -->
  <div class="shoji-action-rail" role="toolbar" aria-label="Suzuribako Tools">
    <button
      type="button"
      class={['rail-pill', isOpen && activeSection === 'stamps' && 'active']}
      onclick={() => onToggleOpen('stamps')}
      {@attach magnetic(0.18)}
    >
      <span class="pill-kanji">朱</span> Stamps &amp; Feelings
    </button>
    <button
      type="button"
      class={['rail-pill', isOpen && activeSection === 'artifacts' && 'active']}
      onclick={() => onToggleOpen('artifacts')}
      {@attach magnetic(0.18)}
    >
      <span class="pill-kanji">貼</span> Photo · Slip · Brush
    </button>
    <button
      type="button"
      class={['rail-pill', isOpen && activeSection === 'rituals' && 'active']}
      onclick={() => onToggleOpen('rituals')}
      {@attach magnetic(0.18)}
    >
      <span class="pill-kanji">印</span> Flap · Burn
    </button>

    <div class="rail-sep" aria-hidden="true"></div>

    <div class="ascii-pill-group" role="group" aria-label="ASCII Render Mode">
      <button type="button" class={['ink-mode-btn', asciiMode === 'braille' && 'active']} onclick={() => onChangeAsciiMode('braille')}>
        Braille 8×
      </button>
      <button type="button" class={['ink-mode-btn', asciiMode === 'directional' && 'active']} onclick={() => onChangeAsciiMode('directional')}>
        ASCII
      </button>
      <button type="button" class={['ink-mode-btn', asciiMode === 'kanji' && 'active']} onclick={() => onChangeAsciiMode('kanji')}>
        漢字 Wash
      </button>
    </div>
  </div>
</div>

<style>
  .suzuribako-dock {
    position: relative;
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    z-index: 35;
  }

  .shoji-action-rail {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 8px;
    border-radius: 13px;
    background: var(--shoji-bg);
    border: 1px solid var(--shoji-border);
    box-shadow:
      0 10px 26px rgba(0, 0, 0, 0.34),
      inset 0 1px 0 rgba(255, 248, 232, 0.08);
  }

  .rail-pill {
    background: transparent;
    border: 1px solid transparent;
    color: var(--text-light-muted);
    font-family: var(--font-sans);
    font-size: 12px;
    font-weight: 500;
    padding: 5px 11px;
    border-radius: 9px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    transition: background 0.16s ease, color 0.16s ease, border-color 0.16s ease;
  }

  .rail-pill:hover,
  .rail-pill.active {
    background: var(--accent-soft);
    border-color: var(--accent-glow);
    color: var(--text-light);
  }

  .pill-kanji {
    font-family: var(--font-display);
    color: var(--accent-2);
    font-size: 12px;
  }

  .rail-sep {
    width: 1px;
    height: 18px;
    background: var(--shoji-border);
    margin: 0 2px;
  }

  .ascii-pill-group {
    display: inline-flex;
    background: rgba(8, 10, 11, 0.48);
    border: 1px solid var(--shoji-border);
    border-radius: 9px;
    padding: 2px;
    gap: 2px;
  }

  .ink-mode-btn {
    border: none;
    background: transparent;
    color: var(--text-light-muted);
    font-family: var(--font-mono);
    font-size: 10.5px;
    padding: 4px 8px;
    border-radius: 7px;
    cursor: pointer;
    transition: background 0.15s ease, color 0.15s ease;
  }

  .ink-mode-btn.active {
    background: var(--accent-soft);
    color: var(--accent-2);
  }

  /* Shiori-Style Translucent Shoji Suzuribako Drawer */
  .shoji-suzuribako {
    position: absolute;
    bottom: 48px;
    width: min(960px, 96%);
    border-radius: 16px;
    background: var(--shoji-bg);
    border: 1px solid color-mix(in srgb, var(--accent-2) 28%, var(--shoji-border));
    box-shadow:
      0 24px 56px rgba(0, 0, 0, 0.56),
      inset 0 1px 0 rgba(255, 248, 232, 0.1);
    overflow: hidden;
    animation: shojiRise 0.22s var(--ease);
    will-change: transform, opacity;
  }

  @keyframes shojiRise {
    from {
      opacity: 0;
      transform: translate3d(0, 12px, 0);
    }
    to {
      opacity: 1;
      transform: translate3d(0, 0, 0);
    }
  }

  .shoji-ribbon {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 8px 14px;
    background: var(--shoji-ribbon);
    border-bottom: 1px solid var(--shoji-border);
  }

  .box-tabs {
    display: flex;
    gap: 6px;
  }

  .box-tab {
    background: transparent;
    border: 1px solid transparent;
    color: var(--text-light-muted);
    font-family: var(--font-sans);
    font-size: 12px;
    padding: 5px 10px;
    border-radius: 8px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  .box-tab.active {
    background: var(--accent-soft);
    border-color: var(--accent-glow);
    color: var(--text-light);
  }

  .tab-kanji {
    font-family: var(--font-display);
    color: var(--accent-2);
  }

  .lid-close {
    background: transparent;
    border: 1px solid var(--shoji-border);
    color: var(--text-light-muted);
    font-size: 11.5px;
    padding: 4px 10px;
    border-radius: 8px;
    cursor: pointer;
  }

  .lid-close:hover {
    color: var(--text-light);
    border-color: var(--accent-glow);
  }

  .shoji-body {
    padding: 14px 16px;
    color: var(--text-light);
  }

  .medallion-studio {
    display: grid;
    grid-template-columns: 204px 1fr;
    gap: 16px;
    align-items: start;
  }

  .shuniku-well-col {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding-right: 14px;
    border-right: 1px solid var(--shoji-border);
  }

  .shuniku-dish {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    text-align: center;
  }

  .shuniku-rim {
    width: 68px;
    height: 68px;
    border-radius: 50%;
    padding: 5px;
    background: radial-gradient(circle at 35% 30%, #f5efe3, #cbbfa8 76%, #8e8068);
    border: 1.5px solid rgba(255, 248, 232, 0.35);
    box-shadow: 0 8px 18px rgba(0, 0, 0, 0.42);
  }

  .shuniku-paste {
    width: 100%;
    height: 100%;
    border-radius: 50%;
    background: radial-gradient(circle at 38% 34%, #e05647, #b53327 65%, #7e1c14);
    display: grid;
    place-items: center;
    color: rgba(255, 240, 228, 0.92);
    font-family: var(--font-display);
    font-size: 12px;
    box-shadow: inset 0 2px 6px rgba(45, 6, 4, 0.5);
  }

  .shuniku-dish small {
    font-size: 11px;
    color: var(--text-light-muted);
    line-height: 1.3;
  }

  .hanko-mini-rack {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 5px;
    width: 100%;
  }

  .hanko-chip {
    background: rgba(255, 248, 232, 0.06);
    border: 1px solid rgba(224, 98, 86, 0.42);
    color: #f08a7e;
    font-family: var(--font-display);
    font-size: 14px;
    padding: 3px 0;
    border-radius: 6px;
    cursor: pointer;
    transition: background 0.14s ease, color 0.14s ease;
  }

  .hanko-chip.active,
  .hanko-chip:hover {
    background: #b8382c;
    color: #fff6ea;
  }

  .custom-hanko-row {
    display: flex;
    gap: 5px;
    width: 100%;
  }

  .kanji-in {
    width: 44px;
    text-align: center;
  }

  .vital-drops {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-top: 6px;
    border-top: 1px solid var(--shoji-border);
  }

  .drop-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 11.5px;
    color: var(--text-light-muted);
  }

  .drops {
    display: flex;
    gap: 5px;
  }

  .ink-drop {
    width: 13px;
    height: 13px;
    border-radius: 50%;
    border: 1.4px solid var(--shoji-border-strong);
    background: transparent;
    padding: 0;
    cursor: pointer;
    transition: transform 0.14s ease, background 0.14s ease;
  }

  .ink-drop.filled {
    background: var(--accent-2);
    border-color: var(--accent-2);
  }

  .ink-drop.calm.filled {
    background: var(--accent);
    border-color: var(--accent);
  }

  .ink-drop:hover {
    transform: scale(1.18);
  }

  /* 8 Curated Fine-Art Edo Medallion Cards (Shiori Gallery Aesthetic!) */
  .medallion-rack-col {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .medallion-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
  }

  .medallion-card {
    background: rgba(255, 248, 232, 0.04);
    border: 1px solid var(--shoji-border);
    border-radius: 11px;
    padding: 6px;
    display: flex;
    flex-direction: column;
    gap: 5px;
    transition: border-color 0.18s ease, transform 0.18s var(--ease), background 0.18s ease;
  }

  .medallion-card:hover {
    transform: translate3d(0, -2px, 0);
    border-color: var(--accent-glow);
  }

  .medallion-card.stamped {
    background: var(--accent-soft);
    border-color: var(--accent-2);
  }

  .medallion-btn {
    appearance: none;
    background: none;
    border: none;
    padding: 0;
    display: flex;
    align-items: center;
    gap: 8px;
    text-align: left;
    cursor: pointer;
    color: var(--text-light);
  }

  .medallion-thumb {
    width: 48px;
    height: 48px;
    border-radius: 7px;
    overflow: hidden;
    flex-shrink: 0;
    border: 1px solid rgba(255, 248, 232, 0.22);
  }

  .medallion-thumb img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .medallion-meta {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .m-label {
    font-family: var(--font-serif);
    font-size: 12px;
    font-weight: 600;
    color: var(--text-light);
  }

  .m-sub {
    font-size: 10px;
    color: var(--text-light-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .petal-meter {
    display: flex;
    gap: 4px;
    padding-left: 2px;
  }

  .petal-dot {
    width: 9px;
    height: 9px;
    border-radius: 50% 50% 50% 0;
    transform: rotate(-45deg);
    border: 1px solid var(--accent-2);
    background: transparent;
    padding: 0;
    cursor: pointer;
  }

  .petal-dot.lit {
    background: var(--accent-2);
  }

  .nuance-tag-row {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
  }

  .inline-field {
    display: flex;
    gap: 6px;
    align-items: center;
    flex: 1;
    min-width: 185px;
  }

  .shoji-suzuribako input[type='text'],
  .shoji-suzuribako textarea,
  .shoji-suzuribako select {
    flex: 1;
    background: rgba(10, 12, 14, 0.56);
    border: 1px solid var(--shoji-border);
    color: var(--text-light);
    padding: 6px 9px;
    font-family: var(--font-serif);
    font-size: 12px;
    border-radius: 8px;
    user-select: text;
  }

  .shoji-suzuribako input[type='file'] {
    font-size: 11.5px;
    color: var(--text-light-muted);
  }

  .shoji-suzuribako input[type='file']::file-selector-button {
    background: var(--accent-soft);
    border: 1px solid var(--accent-glow);
    color: var(--text-light);
    padding: 4px 10px;
    margin-right: 8px;
    border-radius: 7px;
    cursor: pointer;
  }

  .shoji-mini-btn {
    background: rgba(255, 248, 232, 0.08);
    border: 1px solid var(--shoji-border);
    color: var(--text-light);
    padding: 5px 10px;
    border-radius: 8px;
    font-size: 11.5px;
    cursor: pointer;
    white-space: nowrap;
  }

  .shoji-mini-btn.selected,
  .shoji-mini-btn:hover {
    background: var(--accent-soft);
    border-color: var(--accent-glow);
  }

  .accent-stamp-btn {
    background: linear-gradient(120deg, var(--accent), var(--accent-2));
    border: none;
    color: #141210;
    font-weight: 600;
    padding: 6px 14px;
    border-radius: 8px;
    font-size: 12px;
    cursor: pointer;
    white-space: nowrap;
  }

  .accent-stamp-btn:disabled {
    opacity: 0.42;
    cursor: default;
  }

  .tags-strip {
    display: flex;
    gap: 5px;
    flex-wrap: wrap;
  }

  .tag-slip {
    background: var(--accent-soft);
    border: 1px solid var(--accent-glow);
    color: var(--accent-2);
    font-family: var(--font-mono);
    font-size: 10.5px;
    padding: 2px 8px;
    border-radius: 99px;
    cursor: pointer;
  }

  .artifact-workspace {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .artifact-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .sub-pills,
  .side-choice {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
  }

  .sub-pill {
    background: transparent;
    border: 1px solid var(--shoji-border);
    color: var(--text-light-muted);
    padding: 4px 10px;
    border-radius: 8px;
    font-size: 12px;
    cursor: pointer;
  }

  .sub-pill.active {
    background: var(--accent-soft);
    border-color: var(--accent-glow);
    color: var(--text-light);
  }

  .photo-grid {
    display: grid;
    grid-template-columns: 265px 1fr;
    gap: 12px;
  }

  .photo-left,
  .fusen-grid,
  .voice-grid,
  .brush-grid {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .ascii-paper-preview {
    margin: 0;
    height: 156px;
    overflow: auto;
    padding: 9px;
    background: #f5ede0;
    border-radius: 8px;
    color: #221c17;
    font-family: var(--font-mono);
    font-size: 0.56rem;
    line-height: 1.05;
  }

  .swatch-row {
    display: flex;
    gap: 7px;
  }

  .tanzaku-swatch {
    padding: 4px 11px;
    border-radius: 6px;
    border: 1px solid rgba(255, 255, 255, 0.2);
    font-size: 11.5px;
    text-transform: capitalize;
    cursor: pointer;
    color: #241c16;
  }

  .tanzaku-swatch.blush { background: #f3d2cc; }
  .tanzaku-swatch.ochre { background: #f0ddb5; }
  .tanzaku-swatch.sage { background: #d6e2cd; }
  .tanzaku-swatch.indigo { background: #d3dde8; }
  .tanzaku-swatch.selected { outline: 2px solid var(--accent-2); }

  .waveform-strip {
    font-family: var(--font-mono);
    font-size: 1.2rem;
    letter-spacing: 0.12em;
    color: var(--accent-2);
    background: rgba(10, 12, 14, 0.5);
    border: 1px solid var(--shoji-border);
    border-radius: 8px;
    padding: 10px;
    text-align: center;
  }

  .brush-bar {
    display: flex;
    gap: 6px;
    align-items: center;
    flex-wrap: wrap;
  }

  .brush-washi-pad {
    width: 100%;
    height: 122px;
    background: #f5ede0;
    border-radius: 8px;
    cursor: crosshair;
  }

  .ritual-workspace {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
  }

  .ritual-box {
    background: rgba(255, 248, 232, 0.04);
    border: 1px solid var(--shoji-border);
    border-radius: 11px;
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 6px;
  }

  .ritual-box.burn {
    border-color: rgba(212, 82, 72, 0.45);
  }

  .ritual-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .ritual-box p {
    margin: 0;
    font-size: 11.5px;
    color: var(--text-light-muted);
    line-height: 1.4;
  }

  .wipe-toggle {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    color: var(--text-light-muted);
    accent-color: var(--accent);
  }
</style>
