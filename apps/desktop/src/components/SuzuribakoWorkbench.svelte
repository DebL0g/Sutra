<script lang="ts">
  /**
   * Physical Edo Suzuribako (Painted Calligraphy & Stamp Box) + Red Shuniku Paste Dish.
   *
   * Directly inspired by Edo Surimono writing boxes & cute Ukiyo-e woodblock stamps:
   * - ZERO dark rectangular SaaS toolbar
   * - ZERO ugly HTML range sliders (uses tappable vermilion petals & ink-stone drops!)
   * - Dip & stamp adorable Edo woodblock feelings directly onto your Washi spread!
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
  import {
    isSoundEnabled,
    playHankoStampSound,
    playPaperTurnSound,
    setSoundEnabled,
  } from '../lib/edoAudio';
  import {
    EDO_FEELING_STAMPS,
    intensityToPetals,
    petalsToIntensity,
    stampForEmotion,
  } from '../lib/edoStamps';
  import type { AsciiRenderMode } from '../lib/gpuAsciiEngine';
  import EdoStampArt from './EdoStampArt.svelte';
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

  let muted = $state(!isSoundEnabled());
  let dippingShuniku = $state(false);
  let customEmotionLabel = $state('');
  let tagInput = $state('');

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

  // Artifact sub-tabs inside the Suzuribako wooden tray
  let artifactTab = $state<'photo' | 'fusen' | 'voice' | 'doodle'>('photo');
  let targetSide = $state<SpreadSide>('left_day');

  // Photo -> ASCII Woodblock Print
  let photoStyle = $state<AsciiPhotoStyle>('braille_ultra');
  let photoContrastLevel = $state(3); // 1..5 tappable ink-drop contrast
  let photoCaption = $state('');
  let photoPreviewText = $state('');
  let photoConverting = $state(false);
  let lastPhotoBytes = $state<Uint8Array | null>(null);

  // Tanzaku Sticky Paper Slip
  let fusenText = $state('');
  let fusenColor = $state<'ochre' | 'sage' | 'blush' | 'indigo'>('blush');

  // Voice Scroll
  let recordingVoice = $state(false);
  let voiceTitle = $state('');
  let voiceBars = $state<number[]>([2, 4, 6, 3, 5, 7, 4, 2, 5, 6, 3, 4]);
  let voiceMs = $state(0);
  let voiceTimer: ReturnType<typeof setInterval> | null = null;
  let mediaRecorder: MediaRecorder | null = null;

  // Sumi Brush Pad
  let doodleCanvas: HTMLCanvasElement | undefined = $state();
  let doodleDrawing = false;
  let doodleInk = $state<'#221c17' | '#b53a2d' | '#2e4c54'>('#221c17');
  let doodleTitle = $state('');

  // Hanko & Rituals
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

  function triggerDipAnim() {
    dippingShuniku = true;
    setTimeout(() => {
      dippingShuniku = false;
    }, 280);
  }

  function toggleEmotionStamp(kind: EmotionKind) {
    triggerDipAnim();
    playHankoStampSound();
    const exists = entry.emotions.findIndex((e) => e.kind === kind);
    if (exists >= 0) {
      onPatchEntry({ emotions: entry.emotions.filter((_, idx) => idx !== exists) });
    } else {
      const next = [...entry.emotions, { kind, label: null, intensity: 80 }];
      onPatchEntry({ emotions: next });
      onStampFx?.(stampForEmotion(kind).stampTitle);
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
    triggerDipAnim();
    playHankoStampSound();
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
    triggerDipAnim();
    playHankoStampSound();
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

  function toggleSound() {
    muted = !muted;
    setSoundEnabled(!muted);
    if (!muted) playPaperTurnSound();
  }

  onDestroy(() => {
    if (voiceTimer) clearInterval(voiceTimer);
  });
</script>

<div class="suzuribako-dock">
  <!-- Painted Wooden Edo Suzuribako Stamp & Inkstone Box (Slides up gracefully like a real desk tray!) -->
  {#if isOpen}
    <section class="wooden-suzuribako" aria-label="Suzuribako Edo Stamp & Calligraphy Box">
      <!-- Delicate Woodblock Header Rim with Tabs -->
      <header class="box-lid-rim">
        <div class="box-tabs">
          <button
            type="button"
            class={['box-tab', activeSection === 'stamps' && 'active']}
            onclick={() => onToggleOpen('stamps')}
          >
            <span class="tab-seal">朱</span> Cute Stamps &amp; Feelings
          </button>
          <button
            type="button"
            class={['box-tab', activeSection === 'artifacts' && 'active']}
            onclick={() => onToggleOpen('artifacts')}
          >
            <span class="tab-seal">貼</span> Photo · Tanzaku · Brush · Voice
          </button>
          <button
            type="button"
            class={['box-tab', activeSection === 'rituals' && 'active']}
            onclick={() => onToggleOpen('rituals')}
          >
            <span class="tab-seal">印</span> Flap · Capsule · Burn
          </button>
        </div>

        <button type="button" class="lid-close" onclick={() => onToggleOpen()}>
          Close Box ×
        </button>
      </header>

      {#if activeSection === 'stamps'}
        <div class="shuniku-workspace">
          <!-- Left: Illustrated Round Ceramic Shuniku Red Stamp-Paste Dish + Vitality Tea Drops -->
          <div class="shuniku-well-col">
            <div class={['shuniku-dish', dippingShuniku && 'dipping']} title="Shuniku Vermilion Stamp Paste">
              <div class="shuniku-rim">
                <div class="shuniku-paste">
                  <span>朱肉</span>
                </div>
              </div>
              <small>Tap any block to dip &amp; stamp onto Washi</small>
            </div>

            <!-- Carved Hanko Chops -->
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
                class="washi-mini-btn"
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

            <!-- Tappable Inkstone Drops for Energy & Calm (ZERO HTML sliders!) -->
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

          <!-- Right: Wooden Rack of 8 Adorable Cute-Edo Woodblock Feeling Stamps -->
          <div class="stamp-rack-col">
            <div class="cute-stamp-grid">
              {#each stampBlocks as block (block.item.emotion)}
                <div class={['wood-stamp-block', block.activeEmo && 'stamped']}>
                  <button
                    type="button"
                    class="stamp-press-btn"
                    onclick={() => toggleEmotionStamp(block.item.emotion)}
                    aria-label={`${block.item.label} (${block.item.stampTitle})`}
                  >
                    <div class="stamp-art-wrap">
                      <EdoStampArt stamp={block.item.stampId} size={52} />
                    </div>
                    <span class="stamp-name">{block.item.label}</span>
                    <span class="stamp-kanji">{block.item.kanji}</span>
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
                  placeholder="Stamp custom feeling nuance..."
                  onkeydown={(e) => e.key === 'Enter' && addCustomNuance()}
                />
                <button type="button" class="washi-mini-btn" onclick={addCustomNuance}>+ Stamp</button>
              </div>
              <div class="inline-field">
                <input
                  type="text"
                  bind:value={tagInput}
                  placeholder="Add #tag..."
                  onkeydown={(e) => e.key === 'Enter' && addTag()}
                />
                <button type="button" class="washi-mini-btn" onclick={addTag}>+ Tag</button>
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
              <button type="button" class={['washi-mini-btn', targetSide === 'left_day' && 'selected']} onclick={() => (targetSide = 'left_day')}>
                Left (Day)
              </button>
              <button type="button" class={['washi-mini-btn', targetSide === 'right_truth' && 'selected']} onclick={() => (targetSide = 'right_truth')}>
                Right (Truth)
              </button>
            </div>
          </div>

          {#if artifactTab === 'photo'}
            <div class="photo-grid">
              <div class="photo-left">
                <input type="file" accept="image/png,image/jpeg,image/webp" onchange={handlePhotoFileChange} />
                <input type="text" bind:value={photoCaption} placeholder="Washi Polaroid caption..." />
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
                  class="vermilion-stamp-btn"
                  disabled={!photoPreviewText || photoConverting}
                  onclick={() => void pastePhotoPolaroid()}
                >
                  {photoConverting ? 'Developing Ink...' : 'Tape ASCII Polaroid onto Page'}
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
              <button type="button" class="vermilion-stamp-btn" onclick={() => void pinFusenSlip()}>
                Pin Tanzaku Slip to Page
              </button>
            </div>
          {:else if artifactTab === 'voice'}
            <div class="voice-grid">
              <input type="text" bind:value={voiceTitle} placeholder="Title this voice reflection..." />
              <div class="waveform-strip">{barsToAscii(voiceBars)} · {(voiceMs / 1000).toFixed(1)}s</div>
              {#if !recordingVoice}
                <button type="button" class="vermilion-stamp-btn" onclick={() => void startVoiceRecording()}>
                  ● Record Spoken Thought
                </button>
              {:else}
                <button type="button" class="vermilion-stamp-btn" onclick={() => void stopAndSaveVoice()}>
                  ■ Stop &amp; Paste Waveform
                </button>
              {/if}
            </div>
          {:else}
            <div class="brush-grid">
              <div class="brush-bar">
                <input type="text" bind:value={doodleTitle} placeholder="Sketch title..." />
                <button type="button" class={['washi-mini-btn', doodleInk === '#221c17' && 'selected']} onclick={() => (doodleInk = '#221c17')}>Sumi</button>
                <button type="button" class={['washi-mini-btn', doodleInk === '#b53a2d' && 'selected']} onclick={() => (doodleInk = '#b53a2d')}>Cinnabar</button>
                <button type="button" class={['washi-mini-btn', doodleInk === '#2e4c54' && 'selected']} onclick={() => (doodleInk = '#2e4c54')}>Aizome</button>
                <button type="button" class="washi-mini-btn" onclick={clearDoodle}>Clear</button>
                <button type="button" class="vermilion-stamp-btn" onclick={() => void saveDoodleToPage()}>Paste Sketch</button>
              </div>
              <canvas
                bind:this={doodleCanvas}
                width="680"
                height="135"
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
            <button type="button" class="washi-mini-btn" onclick={toggleSecretFlap}>
              {entry.sealed_flap !== null ? 'Remove Flap' : 'Add Folded Flap'}
            </button>
          </div>

          <div class="ritual-box">
            <strong>時 Time Capsule Lock</strong>
            <p>Seal this spread closed until a future date arrives.</p>
            <div class="inline-field">
              <button type="button" class={['washi-mini-btn', capsuleDays === 7 && 'selected']} onclick={() => (capsuleDays = 7)}>7d</button>
              <button type="button" class={['washi-mini-btn', capsuleDays === 30 && 'selected']} onclick={() => (capsuleDays = 30)}>30d</button>
              <button type="button" class={['washi-mini-btn', capsuleDays === 365 && 'selected']} onclick={() => (capsuleDays = 365)}>1y</button>
              <button type="button" class="vermilion-stamp-btn" onclick={sealTimeCapsule}>Seal</button>
            </div>
          </div>

          <div class="ritual-box">
            <strong>葉 Continuation Leaf</strong>
            <p>Stitch an extra overflow sheet into this spread for longer days.</p>
            <button type="button" class="washi-mini-btn" onclick={appendContinuationLeaf}>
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
              class="vermilion-stamp-btn"
              onclick={() => void onBurnEntry(entry.id, burnHardWipe)}
            >
              Burn Spread
            </button>
          </div>
        </div>
      {/if}
    </section>
  {/if}

  <!-- Tiny Floating Paper & Bamboo Bookmark Charms Tucked Gently Beneath Book Edge (ZERO dark bar!) -->
  <div class="floating-book-charms" role="toolbar" aria-label="Edo Stamp & Inkbox Charms">
    <button
      type="button"
      class={['charm-slip primary', isOpen && activeSection === 'stamps' && 'open']}
      onclick={() => onToggleOpen('stamps')}
    >
      <span class="charm-seal">朱</span> Stamps &amp; Feelings
    </button>
    <button
      type="button"
      class={['charm-slip', isOpen && activeSection === 'artifacts' && 'open']}
      onclick={() => onToggleOpen('artifacts')}
    >
      <span class="charm-seal">貼</span> Photo · Slip · Brush
    </button>
    <button
      type="button"
      class={['charm-slip', isOpen && activeSection === 'rituals' && 'open']}
      onclick={() => onToggleOpen('rituals')}
    >
      <span class="charm-seal">印</span> Flap · Burn
    </button>

    <div class="ascii-charm-group" role="group" aria-label="ASCII Render Mode">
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

    <button
      type="button"
      class="charm-slip sound"
      onclick={toggleSound}
      title={muted ? 'Unmute Edo paper & stamp sounds' : 'Mute sounds'}
    >
      {muted ? '♪ Off' : '♪'}
    </button>
  </div>
</div>

<style>
  .suzuribako-dock {
    position: relative;
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    z-index: 35;
  }

  /* Floating Paper Bookmark Charms — Warm Cream Washi & Bamboo Trim (ZERO dark rectangle!) */
  .floating-book-charms {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    justify-content: center;
    padding: 3px 6px;
  }

  .charm-slip {
    background-color: #f5ede0;
    background-image: url('/assets/materials/edo_washi_page.jpg');
    background-size: cover;
    border: 1px solid rgba(58, 44, 30, 0.42);
    color: #241c16;
    font-family: var(--font-serif);
    font-size: 0.75rem;
    padding: 4px 11px;
    border-radius: 3px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    box-shadow: 0 4px 12px rgba(24, 16, 10, 0.2);
    transition: transform 0.16s cubic-bezier(0.22, 0.85, 0.28, 1), border-color 0.16s ease;
  }

  .charm-slip:hover,
  .charm-slip.open {
    transform: translate3d(0, -2px, 0);
    border-color: #b53a2d;
  }

  .charm-slip.open {
    background: #fcf4e6;
    box-shadow: 0 5px 14px rgba(181, 58, 45, 0.22);
  }

  .charm-seal {
    display: inline-grid;
    place-items: center;
    width: 17px;
    height: 17px;
    background: #b53a2d;
    color: #fff6ea;
    font-size: 0.68rem;
    border-radius: 2px;
  }

  .ascii-charm-group {
    display: inline-flex;
    background: #f5ede0;
    border: 1px solid rgba(58, 44, 30, 0.4);
    border-radius: 3px;
    overflow: hidden;
    box-shadow: 0 4px 12px rgba(24, 16, 10, 0.18);
  }

  .ink-mode-btn {
    border: none;
    background: transparent;
    color: #5c4d3e;
    font-family: var(--font-mono);
    font-size: 0.66rem;
    padding: 5px 8px;
    cursor: pointer;
  }

  .ink-mode-btn.active {
    background: #2e4c54;
    color: #f8f2e4;
  }

  /* Painted Wooden Edo Suzuribako Box (Warm Cedar Rim + Cream Washi Lining — NOT a dark SaaS panel!) */
  .wooden-suzuribako {
    position: absolute;
    bottom: 38px;
    width: min(940px, 95%);
    background-color: #f4ead6;
    background-image:
      linear-gradient(180deg, rgba(255, 252, 244, 0.45), rgba(226, 210, 180, 0.25)),
      url('/assets/materials/edo_washi_page.jpg');
    background-size: cover;
    border: 4px solid #7a4b2a;
    outline: 1.5px solid #c99e56;
    outline-offset: -7px;
    border-radius: 6px;
    padding: 14px 18px 14px;
    color: #241c16;
    box-shadow:
      0 22px 44px rgba(18, 12, 8, 0.36),
      inset 0 0 18px rgba(112, 78, 42, 0.14);
    animation: boxSlideUp 0.2s cubic-bezier(0.22, 0.85, 0.28, 1);
    will-change: transform, opacity;
  }

  @keyframes boxSlideUp {
    from {
      opacity: 0;
      transform: translate3d(0, 12px, 0);
    }
    to {
      opacity: 1;
      transform: translate3d(0, 0, 0);
    }
  }

  .box-lid-rim {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-bottom: 9px;
    margin-bottom: 10px;
    border-bottom: 1.5px solid rgba(122, 75, 42, 0.28);
  }

  .box-tabs {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }

  .box-tab {
    background: rgba(255, 250, 240, 0.65);
    border: 1px solid rgba(102, 74, 46, 0.3);
    color: #4d3d2e;
    font-family: var(--font-serif);
    font-size: 0.76rem;
    padding: 4px 10px;
    border-radius: 3px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  .box-tab.active {
    background: #fffaf0;
    color: #221a14;
    border-color: #b53a2d;
    font-weight: 700;
  }

  .tab-seal {
    color: #b53a2d;
    font-weight: 700;
  }

  .lid-close {
    background: transparent;
    border: 1px solid rgba(90, 68, 46, 0.34);
    color: #544332;
    font-size: 0.72rem;
    padding: 3px 9px;
    border-radius: 3px;
    cursor: pointer;
  }

  .shuniku-workspace {
    display: grid;
    grid-template-columns: 208px 1fr;
    gap: 16px;
    align-items: start;
  }

  .shuniku-well-col {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding-right: 12px;
    border-right: 1px dashed rgba(108, 82, 54, 0.3);
  }

  /* Illustrated Round Ceramic Shuniku Red Stamp-Paste Dish (Inspired by Ref #2 & #10) */
  .shuniku-dish {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    text-align: center;
  }

  .shuniku-rim {
    width: 72px;
    height: 72px;
    border-radius: 50%;
    padding: 6px;
    background: radial-gradient(circle at 35% 30%, #fcf8ef, #dfd3bc 75%, #b5a384);
    border: 2px solid #594430;
    box-shadow: 0 5px 12px rgba(26, 18, 10, 0.22);
    transition: transform 0.16s cubic-bezier(0.22, 0.85, 0.28, 1);
  }

  .shuniku-dish.dipping .shuniku-rim {
    transform: scale(0.92);
  }

  .shuniku-paste {
    width: 100%;
    height: 100%;
    border-radius: 50%;
    background: radial-gradient(circle at 38% 34%, #dc5546, #b53327 65%, #841f17);
    display: grid;
    place-items: center;
    color: rgba(255, 236, 224, 0.88);
    font-size: 0.72rem;
    letter-spacing: 0.08em;
    box-shadow: inset 0 2px 6px rgba(56, 8, 4, 0.45);
  }

  .shuniku-dish small {
    font-size: 0.65rem;
    color: #6b5845;
    line-height: 1.25;
  }

  .hanko-mini-rack {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 4px;
    width: 100%;
  }

  .hanko-chip {
    background: #fff9ee;
    border: 1.4px solid rgba(181, 58, 45, 0.45);
    color: #a83226;
    font-family: var(--font-serif);
    font-weight: 700;
    font-size: 0.86rem;
    padding: 3px 0;
    border-radius: 2px;
    cursor: pointer;
  }

  .hanko-chip.active {
    background: #b53a2d;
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
    gap: 5px;
    padding-top: 4px;
    border-top: 1px solid rgba(102, 76, 48, 0.18);
  }

  .drop-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 0.7rem;
    color: #5c4a38;
  }

  .drops {
    display: flex;
    gap: 5px;
  }

  .ink-drop {
    width: 13px;
    height: 13px;
    border-radius: 50%;
    border: 1.4px solid #8a6a4a;
    background: transparent;
    cursor: pointer;
    padding: 0;
    transition: transform 0.12s ease, background 0.12s ease;
  }

  .ink-drop.filled {
    background: #b53a2d;
    border-color: #8f261b;
  }

  .ink-drop.calm.filled {
    background: #355863;
    border-color: #243f47;
  }

  .ink-drop:hover {
    transform: scale(1.16);
  }

  /* 8 Cute-Edo Wooden Stamp Blocks */
  .stamp-rack-col {
    display: flex;
    flex-direction: column;
    gap: 9px;
  }

  .cute-stamp-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
  }

  .wood-stamp-block {
    background: #fcf7ec;
    border: 1.5px solid rgba(98, 74, 48, 0.34);
    border-bottom: 3px solid #967450;
    border-radius: 4px;
    padding: 5px 6px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    transition: transform 0.14s ease, border-color 0.14s ease, background 0.14s ease;
  }

  .wood-stamp-block:hover {
    transform: translate3d(0, -2px, 0);
    border-color: #b53a2d;
  }

  .wood-stamp-block.stamped {
    background: #fff5e9;
    border-color: #b53a2d;
    box-shadow: 0 3px 10px rgba(181, 58, 45, 0.18);
  }

  .stamp-press-btn {
    appearance: none;
    background: none;
    border: none;
    padding: 0;
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1px;
    cursor: pointer;
    color: #241c16;
    font-family: var(--font-serif);
  }

  .stamp-art-wrap {
    mix-blend-mode: multiply;
  }

  .stamp-name {
    font-size: 0.71rem;
    font-weight: 700;
  }

  .stamp-kanji {
    font-size: 0.62rem;
    color: #9e3428;
  }

  .petal-meter {
    display: flex;
    gap: 4px;
    padding-top: 2px;
  }

  .petal-dot {
    width: 9px;
    height: 9px;
    border-radius: 50% 50% 50% 0;
    transform: rotate(-45deg);
    border: 1px solid #b53a2d;
    background: transparent;
    padding: 0;
    cursor: pointer;
  }

  .petal-dot.lit {
    background: #b53a2d;
  }

  .nuance-tag-row {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
  }

  .inline-field {
    display: flex;
    gap: 5px;
    align-items: center;
    flex: 1;
    min-width: 190px;
  }

  .wooden-suzuribako input[type='text'],
  .wooden-suzuribako textarea,
  .wooden-suzuribako select {
    flex: 1;
    background: rgba(255, 252, 245, 0.85);
    border: 1px solid rgba(98, 74, 48, 0.36);
    color: #221b15;
    padding: 5px 8px;
    font-family: var(--font-serif);
    font-size: 0.76rem;
    border-radius: 3px;
    user-select: text;
  }

  .wooden-suzuribako input[type='file'] {
    font-family: var(--font-serif);
    font-size: 0.72rem;
    color: #4d3e30;
  }

  .wooden-suzuribako input[type='file']::file-selector-button {
    background: #efe3cc;
    border: 1px solid rgba(98, 74, 48, 0.44);
    color: #261d16;
    padding: 4px 10px;
    margin-right: 8px;
    border-radius: 3px;
    font-family: var(--font-serif);
    font-size: 0.72rem;
    cursor: pointer;
  }

  .washi-mini-btn {
    background: #efe4ce;
    border: 1px solid rgba(96, 72, 46, 0.42);
    color: #2a2018;
    padding: 4px 10px;
    border-radius: 3px;
    font-family: var(--font-serif);
    font-size: 0.72rem;
    cursor: pointer;
    white-space: nowrap;
  }

  .washi-mini-btn.selected {
    background: #2e4c54;
    color: #faf3e5;
    border-color: #233b42;
  }

  .vermilion-stamp-btn {
    background: #b53a2d;
    border: 1px solid #8a261c;
    color: #fff8ee;
    padding: 5px 12px;
    border-radius: 3px;
    font-family: var(--font-serif);
    font-size: 0.74rem;
    cursor: pointer;
    white-space: nowrap;
  }

  .vermilion-stamp-btn:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .tags-strip {
    display: flex;
    gap: 4px;
    flex-wrap: wrap;
  }

  .tag-slip {
    background: #ebe0ca;
    border: 1px solid rgba(96, 74, 52, 0.34);
    color: #4d3e30;
    font-family: var(--font-mono);
    font-size: 0.64rem;
    padding: 2px 7px;
    border-radius: 2px;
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
    font-size: 0.72rem;
  }

  .sub-pill {
    background: rgba(255, 250, 240, 0.6);
    border: 1px solid rgba(96, 72, 46, 0.32);
    color: #4f3f30;
    padding: 4px 10px;
    border-radius: 3px;
    font-family: var(--font-serif);
    font-size: 0.73rem;
    cursor: pointer;
  }

  .sub-pill.active {
    background: #b53a2d;
    color: #fff8ee;
    border-color: #932a1f;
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
    height: 162px;
    overflow: auto;
    padding: 9px;
    background: #fbf6eb;
    border: 1.5px solid #2b221b;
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
    border-radius: 2px;
    border: 1px solid rgba(54, 42, 30, 0.35);
    font-size: 0.71rem;
    text-transform: capitalize;
    cursor: pointer;
    color: #241c16;
  }

  .tanzaku-swatch.blush { background: #f3d2cc; }
  .tanzaku-swatch.ochre { background: #f0ddb5; }
  .tanzaku-swatch.sage { background: #d6e2cd; }
  .tanzaku-swatch.indigo { background: #d3dde8; }
  .tanzaku-swatch.selected { outline: 2px solid #b53a2d; }

  .waveform-strip {
    font-family: var(--font-mono);
    font-size: 1.2rem;
    letter-spacing: 0.12em;
    color: #b53a2d;
    background: #fbf6eb;
    border: 1px solid rgba(96, 72, 46, 0.35);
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
    height: 128px;
    background: #fbf6eb;
    border: 1.5px solid #2b221b;
    cursor: crosshair;
  }

  .ritual-workspace {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
  }

  .ritual-box {
    background: rgba(255, 251, 242, 0.72);
    border: 1px solid rgba(102, 76, 48, 0.32);
    border-radius: 4px;
    padding: 10px 11px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 6px;
  }

  .ritual-box.burn {
    border-color: rgba(181, 58, 45, 0.5);
  }

  .ritual-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .ritual-box p {
    margin: 0;
    font-size: 0.71rem;
    color: #5c4c3b;
    line-height: 1.38;
  }

  .wipe-toggle {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 0.7rem;
    accent-color: #b53a2d;
  }
</style>
