<script lang="ts">
  import { onDestroy } from 'svelte';
  import {
    convertPhotoToAscii,
    type AddAttachmentRequest,
    type AsciiPhotoStyle,
    type EmotionKind,
    type EmotionWeight,
    type SpreadEntry,
    type SpreadSide,
  } from '../lib/bridge';
  import {
    isSoundEnabled,
    playHankoStampSound,
    setSoundEnabled,
  } from '../lib/edoAudio';
  import type { AsciiRenderMode } from '../lib/gpuAsciiEngine';

  type WorkbenchDrawer = 'heart' | 'insert' | 'seal' | 'ritual' | null;
  type InsertTool = 'photo' | 'fusen' | 'voice' | 'doodle';

  interface Props {
    entry: SpreadEntry;
    asciiMode: AsciiRenderMode;
    onChangeAsciiMode: (mode: AsciiRenderMode) => void;
    onPatchEntry: (patch: Partial<SpreadEntry>) => void;
    onAddAttachment: (req: AddAttachmentRequest) => Promise<void>;
    onToggleBookmark: (bookmarked: boolean) => void;
    onBurnEntry: (hardWipe: boolean) => Promise<void>;
    onNewSpread: () => void;
  }

  let {
    entry,
    asciiMode,
    onChangeAsciiMode,
    onPatchEntry,
    onAddAttachment,
    onToggleBookmark,
    onBurnEntry,
    onNewSpread,
  }: Props = $props();

  let activeDrawer = $state<WorkbenchDrawer>(null);
  let insertTool = $state<InsertTool>('photo');
  let targetSide = $state<SpreadSide>('left_day');
  let soundOn = $state(isSoundEnabled());

  // Heart / Emotion Inkstone state
  let customEmotionLabel = $state('');
  let tagInput = $state('');

  // Photo -> ASCII Polaroid state
  let photoStyle = $state<AsciiPhotoStyle>('braille_ultra');
  let photoCaption = $state('');
  let photoPreviewText = $state('');
  let photoContrast = $state(1.2);
  let photoConverting = $state(false);
  let lastPhotoBytes: Uint8Array | null = null;

  // Fusen sticky margin note state
  let fusenColor = $state<'ochre' | 'sage' | 'blush' | 'indigo'>('ochre');
  let fusenText = $state('');

  // Voice memo state
  let recordingVoice = $state(false);
  let voiceTitle = $state('');
  let voiceMs = $state(0);
  let voiceBars = $state<number[]>([2, 4, 3, 6, 5, 3, 2, 5, 7, 4, 3, 2]);
  let voiceTimer: ReturnType<typeof setInterval> | null = null;
  let mediaRecorder: MediaRecorder | null = null;

  // Sumi-Ink Doodle Pad state
  let doodleCanvas: HTMLCanvasElement | undefined = $state();
  let doodleTitle = $state('');
  let doodleInk = $state<'#1f1812' | '#6b5b4b' | '#9e2b22'>('#1f1812');
  let doodleSize = $state(3);
  let drawingDoodle = false;
  let lastPt: { x: number; y: number } | null = null;

  // Seal / Hanko / Flap / Time Capsule state
  let customHanko = $state('静');
  let hankoCaption = $state('');
  let flapDraft = $state('');
  let capsuleDays = $state(30);

  // Burn ritual state
  let burnHardWipe = $state(true);
  let burning = $state(false);

  const EMOTION_CATALOG: { kind: EmotionKind; label: string; kanji: string }[] = [
    { kind: 'serenity', label: 'Serenity', kanji: '静' },
    { kind: 'clarity', label: 'Clarity', kanji: '明' },
    { kind: 'quiet_hope', label: 'Quiet Hope', kanji: '望' },
    { kind: 'gratitude', label: 'Gratitude', kanji: '謝' },
    { kind: 'joy', label: 'Joy', kanji: '喜' },
    { kind: 'wonder', label: 'Wonder', kanji: '驚' },
    { kind: 'melancholy', label: 'Melancholy', kanji: '愁' },
    { kind: 'longing', label: 'Longing', kanji: '恋' },
    { kind: 'exhaustion', label: 'Exhaustion', kanji: '疲' },
    { kind: 'grief', label: 'Grief', kanji: '悲' },
    { kind: 'anxiety', label: 'Anxiety', kanji: '不安' },
    { kind: 'restless', label: 'Restless', kanji: '躁' },
    { kind: 'quiet_anger', label: 'Quiet Anger', kanji: '怒' },
  ];

  const HANKO_PRESETS: { glyph: string; caption: string }[] = [
    { glyph: '静', caption: 'Stillness' },
    { glyph: '心', caption: 'Heart-Mind' },
    { glyph: '灯', caption: 'Lantern' },
    { glyph: '夢', caption: 'Dream' },
    { glyph: '覚', caption: 'Awakening' },
    { glyph: '和', caption: 'Harmony' },
    { glyph: '空', caption: 'Open Sky' },
    { glyph: '道', caption: 'The Way' },
    { glyph: '喜', caption: 'Quiet Joy' },
    { glyph: '縁', caption: 'Connection' },
  ];

  function toggleDrawer(drawer: WorkbenchDrawer) {
    activeDrawer = activeDrawer === drawer ? null : drawer;
    if (activeDrawer === 'seal') {
      customHanko = entry.hanko_stamp?.glyph ?? '静';
      hankoCaption = entry.hanko_stamp?.caption ?? '';
      flapDraft = entry.sealed_flap ?? '';
    }
  }

  function toggleSound() {
    soundOn = !soundOn;
    setSoundEnabled(soundOn);
  }

  // --- Heart / Emotion Inkstone ---------------------------------------------
  function hasEmotion(kind: EmotionKind): boolean {
    return entry.emotions.some((e) => e.kind === kind && !e.label);
  }

  function toggleEmotion(kind: EmotionKind) {
    const exists = entry.emotions.some((e) => e.kind === kind && !e.label);
    const next: EmotionWeight[] = exists
      ? entry.emotions.filter((e) => !(e.kind === kind && !e.label))
      : [...entry.emotions, { kind, label: null, intensity: 68 }];
    onPatchEntry({ emotions: next });
  }

  function setEmotionIntensity(index: number, intensity: number) {
    const next = entry.emotions.map((e, i) => (i === index ? { ...e, intensity } : e));
    onPatchEntry({ emotions: next });
  }

  function removeEmotion(index: number) {
    onPatchEntry({ emotions: entry.emotions.filter((_, i) => i !== index) });
  }

  function addCustomEmotion() {
    const label = customEmotionLabel.trim();
    if (!label) return;
    onPatchEntry({
      emotions: [...entry.emotions, { kind: 'custom', label, intensity: 70 }],
    });
    customEmotionLabel = '';
  }

  function addTag() {
    const cleaned = tagInput.trim().replace(/^#/, '');
    if (!cleaned || entry.tags.includes(cleaned)) return;
    onPatchEntry({ tags: [...entry.tags, cleaned] });
    tagInput = '';
  }

  function removeTag(tag: string) {
    onPatchEntry({ tags: entry.tags.filter((t) => t !== tag) });
  }

  // --- Photo -> High-Render ASCII Polaroid ----------------------------------
  async function runPhotoConversion(bytes: Uint8Array) {
    photoConverting = true;
    try {
      const render = await convertPhotoToAscii(bytes, {
        width: 48,
        style: photoStyle,
        contrast: photoContrast,
        brightness: 0,
        edge_boost: 0.3,
        invert: false,
        char_aspect: 1.9,
      });
      photoPreviewText = render.lines.join('\n');
    } finally {
      photoConverting = false;
    }
  }

  async function handlePhotoFileChange(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!photoCaption) photoCaption = file.name.replace(/\.[^.]+$/, '');
    const buffer = await file.arrayBuffer();
    lastPhotoBytes = new Uint8Array(buffer);
    await runPhotoConversion(lastPhotoBytes);
  }

  async function pastePhotoPolaroid() {
    if (!photoPreviewText.trim()) return;
    await onAddAttachment({
      entry_id: entry.id,
      kind: 'photo_ascii_polaroid',
      side: targetSide,
      title: photoCaption.trim() || 'Sumi Polaroid',
      ascii_payload: photoPreviewText,
    });
    photoPreviewText = '';
    photoCaption = '';
    lastPhotoBytes = null;
    activeDrawer = null;
  }

  // --- Fusen Sticky Margin Slip ---------------------------------------------
  async function pinFusenSlip() {
    const text = fusenText.trim();
    if (!text) return;
    await onAddAttachment({
      entry_id: entry.id,
      kind: 'margin_note',
      side: targetSide,
      title: fusenColor,
      ascii_payload: text,
    });
    fusenText = '';
    activeDrawer = null;
  }

  // --- Voice Memo + Live ASCII Soundwave ------------------------------------
  function barsToAscii(bars: number[]): string {
    const blocks = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'];
    return bars.map((v) => blocks[Math.max(0, Math.min(7, v))]).join('');
  }

  async function startVoiceRecording() {
    recordingVoice = true;
    voiceMs = 0;
    voiceBars = [1, 3, 5, 4, 6, 3, 2, 5, 7, 4, 2, 3, 5, 6, 4, 2];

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
      const nextBar = Math.floor(1 + Math.random() * 7);
      voiceBars = [...voiceBars.slice(1), nextBar];
    }, 150);
  }

  async function stopAndSaveVoice() {
    recordingVoice = false;
    if (voiceTimer) {
      clearInterval(voiceTimer);
      voiceTimer = null;
    }
    if (mediaRecorder) {
      try {
        mediaRecorder.stop();
        mediaRecorder.stream.getTracks().forEach((t) => t.stop());
      } catch {
        // ignore cleanup errors
      }
      mediaRecorder = null;
    }

    await onAddAttachment({
      entry_id: entry.id,
      kind: 'voice_memo',
      side: targetSide,
      title: voiceTitle.trim() || 'Voice Reflection',
      ascii_payload: barsToAscii(voiceBars),
      duration_ms: Math.max(1000, voiceMs),
    });
    voiceTitle = '';
    voiceMs = 0;
    activeDrawer = null;
  }

  // --- Sumi-Ink Doodle Pad --------------------------------------------------
  function canvasPoint(e: PointerEvent): { x: number; y: number } | null {
    if (!doodleCanvas) return null;
    const rect = doodleCanvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * doodleCanvas.width,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * doodleCanvas.height,
    };
  }

  function startDoodle(e: PointerEvent) {
    drawingDoodle = true;
    lastPt = canvasPoint(e);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function moveDoodle(e: PointerEvent) {
    if (!drawingDoodle || !doodleCanvas || !lastPt) return;
    const pt = canvasPoint(e);
    const ctx = doodleCanvas.getContext('2d');
    if (!pt || !ctx) return;
    ctx.strokeStyle = doodleInk;
    ctx.lineWidth = doodleSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPt.x, lastPt.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPt = pt;
  }

  function endDoodle() {
    drawingDoodle = false;
    lastPt = null;
  }

  function clearDoodle() {
    if (!doodleCanvas) return;
    doodleCanvas.getContext('2d')?.clearRect(0, 0, doodleCanvas.width, doodleCanvas.height);
  }

  async function saveDoodle() {
    if (!doodleCanvas) return;
    const dataUrl = doodleCanvas.toDataURL('image/png');
    await onAddAttachment({
      entry_id: entry.id,
      kind: 'ink_doodle',
      side: targetSide,
      title: doodleTitle.trim() || 'Sumi Brush Sketch',
      blob_ref: dataUrl,
    });
    clearDoodle();
    doodleTitle = '';
    activeDrawer = null;
  }

  // --- Seal / Hanko / Secret Flap / Time Capsule ----------------------------
  function stampHanko(glyph: string, caption: string) {
    playHankoStampSound();
    onPatchEntry({
      hanko_stamp: {
        glyph: glyph.trim().slice(0, 2) || '静',
        caption: caption.trim() || null,
        stamped_at: new Date().toISOString(),
      },
    });
  }

  function saveSecretFlap() {
    const cleaned = flapDraft.trim();
    onPatchEntry({ sealed_flap: cleaned ? cleaned : null });
    activeDrawer = null;
  }

  function sealTimeCapsule() {
    const unlock = new Date(Date.now() + capsuleDays * 86_400_000).toISOString();
    playHankoStampSound();
    onPatchEntry({ time_capsule_unlock_at: unlock });
    activeDrawer = null;
  }

  // --- Ritual (Continuation Sheet / Burn) -----------------------------------
  function appendContinuationLeaf() {
    const nextNum = entry.extra_pages.length + 2;
    onPatchEntry({
      extra_pages: [...entry.extra_pages, { page_number: nextNum, body: '' }],
    });
    activeDrawer = null;
  }

  async function confirmBurn() {
    burning = true;
    try {
      await onBurnEntry(burnHardWipe);
      activeDrawer = null;
    } finally {
      burning = false;
    }
  }

  onDestroy(() => {
    if (voiceTimer) clearInterval(voiceTimer);
  });
</script>

<div class="suzuribako-dock" aria-label="Suzuribako Calligraphy Workbench">
  <!-- Expandable Lacquered Wooden Tray Popover -->
  {#if activeDrawer}
    <section class="workbench-tray" aria-label={`Workbench ${activeDrawer} tray`}>
      <header class="tray-head">
        <span class="tray-title">
          {#if activeDrawer === 'heart'}
            心 · Inkstone Emotion Blender &amp; Body Check-In
          {:else if activeDrawer === 'insert'}
            貼 · Place onto Washi (Photo · Note · Voice · Brush)
          {:else if activeDrawer === 'seal'}
            印 · Vermilion Hanko, Secret Flap &amp; Time Capsule
          {:else}
            火 · Folio Continuation, Ribbon &amp; Impermanence Ritual
          {/if}
        </span>
        <button type="button" class="tray-close" onclick={() => (activeDrawer = null)}>
          Close ×
        </button>
      </header>

      {#if activeDrawer === 'heart'}
        <div class="tray-body heart-grid">
          <div class="col">
            <span class="sub-label">Tap feelings to drop ink into the stone</span>
            <div class="emotion-chips">
              {#each EMOTION_CATALOG as item (item.kind)}
                <button
                  type="button"
                  class={['emo-btn', hasEmotion(item.kind) && 'active']}
                  onclick={() => toggleEmotion(item.kind)}
                >
                  <b>{item.kanji}</b> {item.label}
                </button>
              {/each}
            </div>

            <div class="inline-add">
              <input
                type="text"
                bind:value={customEmotionLabel}
                placeholder="Add a custom nuance (e.g. bittersweet nostalgia)..."
                onkeydown={(e) => e.key === 'Enter' && addCustomEmotion()}
              />
              <button type="button" class="mini-btn" onclick={addCustomEmotion}>+ Add</button>
            </div>
          </div>

          <div class="col">
            <span class="sub-label">Active Blend &amp; Somatic Vitality</span>
            <div class="active-blends">
              {#if entry.emotions.length === 0}
                <p class="hint-text">Pick one or more feelings on the left to shift the living Sumi-e scene.</p>
              {:else}
                {#each entry.emotions as emo, idx (`${emo.kind}-${emo.label ?? ''}-${idx}`)}
                  <div class="blend-slider">
                    <span class="blend-name">{emo.label ?? emo.kind.replace('_', ' ')}</span>
                    <input
                      type="range"
                      min="1"
                      max="100"
                      value={emo.intensity}
                      oninput={(e) => setEmotionIntensity(idx, Number(e.currentTarget.value))}
                    />
                    <span class="blend-pct">{emo.intensity}%</span>
                    <button type="button" class="x-btn" onclick={() => removeEmotion(idx)}>×</button>
                  </div>
                {/each}
              {/if}
            </div>

            <div class="vital-sliders">
              <label>
                <span>Energy ({entry.energy_level ?? 50})</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={entry.energy_level ?? 50}
                  oninput={(e) => onPatchEntry({ energy_level: Number(e.currentTarget.value) })}
                />
              </label>
              <label>
                <span>Calm ({entry.calm_level ?? 50})</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={entry.calm_level ?? 50}
                  oninput={(e) => onPatchEntry({ calm_level: Number(e.currentTarget.value) })}
                />
              </label>
            </div>

            <div class="inline-add">
              <input
                type="text"
                bind:value={tagInput}
                placeholder="Add #tag..."
                onkeydown={(e) => e.key === 'Enter' && addTag()}
              />
              <button type="button" class="mini-btn" onclick={addTag}>+ Tag</button>
            </div>
            {#if entry.tags.length > 0}
              <div class="tag-pills">
                {#each entry.tags as tag (tag)}
                  <button type="button" class="tag-rm" onclick={() => removeTag(tag)}>
                    #{tag} ×
                  </button>
                {/each}
              </div>
            {/if}
          </div>
        </div>
      {:else if activeDrawer === 'insert'}
        <div class="tray-body">
          <div class="tool-switcher">
            <div class="sub-tabs">
              <button type="button" class={['sub-tab', insertTool === 'photo' && 'active']} onclick={() => (insertTool = 'photo')}>
                Photo → ASCII Print
              </button>
              <button type="button" class={['sub-tab', insertTool === 'fusen' && 'active']} onclick={() => (insertTool = 'fusen')}>
                Sticky Fusen Note
              </button>
              <button type="button" class={['sub-tab', insertTool === 'voice' && 'active']} onclick={() => (insertTool = 'voice')}>
                Voice Waveform
              </button>
              <button type="button" class={['sub-tab', insertTool === 'doodle' && 'active']} onclick={() => (insertTool = 'doodle')}>
                Sumi Brush Sketch
              </button>
            </div>

            <div class="side-toggle">
              <span>Place on:</span>
              <button type="button" class={['mini-btn', targetSide === 'left_day' && 'selected']} onclick={() => (targetSide = 'left_day')}>
                Left (Day)
              </button>
              <button type="button" class={['mini-btn', targetSide === 'right_truth' && 'selected']} onclick={() => (targetSide = 'right_truth')}>
                Right (Truth)
              </button>
            </div>
          </div>

          {#if insertTool === 'photo'}
            <div class="photo-studio">
              <div class="photo-controls">
                <input type="file" accept="image/png,image/jpeg,image/webp" onchange={handlePhotoFileChange} />
                <input type="text" bind:value={photoCaption} placeholder="Polaroid caption..." />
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
                <label class="contrast-ctl">
                  <span>Ink Contrast</span>
                  <input
                    type="range"
                    min="0.6"
                    max="2.2"
                    step="0.1"
                    bind:value={photoContrast}
                    onchange={() => {
                      if (lastPhotoBytes) void runPhotoConversion(lastPhotoBytes);
                    }}
                  />
                </label>
                <button
                  type="button"
                  class="primary-stamp"
                  disabled={!photoPreviewText || photoConverting}
                  onclick={() => void pastePhotoPolaroid()}
                >
                  {photoConverting ? 'Developing Ink...' : 'Tape ASCII Polaroid onto Page'}
                </button>
              </div>
              <pre class="ascii-preview">{photoPreviewText || 'Pick any photo (PNG / JPEG / WebP)\nto etch it into high-render Sumi-ink ASCII.'}</pre>
            </div>
          {:else if insertTool === 'fusen'}
            <div class="fusen-studio">
              <div class="fusen-colors">
                {#each ['ochre', 'sage', 'blush', 'indigo'] as color (color)}
                  <button
                    type="button"
                    class={['fusen-dot', color, fusenColor === color && 'selected']}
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
              <button type="button" class="primary-stamp" onclick={() => void pinFusenSlip()}>
                Pin Fusen Slip to Margin
              </button>
            </div>
          {:else if insertTool === 'voice'}
            <div class="voice-studio">
              <input type="text" bind:value={voiceTitle} placeholder="Title this voice reflection..." />
              <div class="waveform-preview">{barsToAscii(voiceBars)} · {(voiceMs / 1000).toFixed(1)}s</div>
              <div class="voice-btns">
                {#if !recordingVoice}
                  <button type="button" class="primary-stamp" onclick={() => void startVoiceRecording()}>
                    ● Begin Recording
                  </button>
                {:else}
                  <button type="button" class="primary-stamp" onclick={() => void stopAndSaveVoice()}>
                    ■ Stop &amp; Stamp Waveform
                  </button>
                {/if}
              </div>
            </div>
          {:else}
            <div class="doodle-studio">
              <div class="doodle-bar">
                <input type="text" bind:value={doodleTitle} placeholder="Sketch title..." />
                <button type="button" class={['mini-btn', doodleInk === '#1f1812' && 'selected']} onclick={() => (doodleInk = '#1f1812')}>Sumi</button>
                <button type="button" class={['mini-btn', doodleInk === '#6b5b4b' && 'selected']} onclick={() => (doodleInk = '#6b5b4b')}>Wash</button>
                <button type="button" class={['mini-btn', doodleInk === '#9e2b22' && 'selected']} onclick={() => (doodleInk = '#9e2b22')}>Vermilion</button>
                <input type="range" min="1" max="10" bind:value={doodleSize} title="Brush width" />
                <button type="button" class="mini-btn" onclick={clearDoodle}>Clear</button>
                <button type="button" class="primary-stamp" onclick={() => void saveDoodle()}>Dry &amp; Paste</button>
              </div>
              <canvas
                bind:this={doodleCanvas}
                width="520"
                height="130"
                class="doodle-pad"
                onpointerdown={startDoodle}
                onpointermove={moveDoodle}
                onpointerup={endDoodle}
                onpointercancel={endDoodle}
              ></canvas>
            </div>
          {/if}
        </div>
      {:else if activeDrawer === 'seal'}
        <div class="tray-body seal-grid">
          <div class="col">
            <span class="sub-label">Press a Vermilion Hanko Seal</span>
            <div class="hanko-presets">
              {#each HANKO_PRESETS as preset (preset.glyph)}
                <button
                  type="button"
                  class={['hanko-opt', entry.hanko_stamp?.glyph === preset.glyph && 'active']}
                  onclick={() => stampHanko(preset.glyph, preset.caption)}
                >
                  <b>{preset.glyph}</b>
                  <small>{preset.caption}</small>
                </button>
              {/each}
            </div>
            <div class="inline-add">
              <input type="text" maxlength="2" bind:value={customHanko} placeholder="Kanji" class="short-in" />
              <input type="text" bind:value={hankoCaption} placeholder="Seal caption..." />
              <button type="button" class="primary-stamp" onclick={() => stampHanko(customHanko, hankoCaption)}>
                Stamp 印
              </button>
            </div>
          </div>

          <div class="col">
            <span class="sub-label">Folded Secret Paper Flap (Excluded from Search)</span>
            <textarea
              rows="2"
              bind:value={flapDraft}
              placeholder="Tuck raw unfiltered thoughts behind a folded rice-paper flap..."
            ></textarea>
            <button type="button" class="mini-btn" onclick={saveSecretFlap}>
              {flapDraft.trim() ? 'Fold & Tuck Secret Flap' : 'Clear Secret Flap'}
            </button>

            <span class="sub-label" style="margin-top: 8px;">Time-Capsule Wax Seal</span>
            <div class="inline-add">
              <select bind:value={capsuleDays}>
                <option value={7}>Unlock in 7 days</option>
                <option value={30}>Unlock in 30 days</option>
                <option value={90}>Unlock in 3 months</option>
                <option value={365}>Unlock in 1 year</option>
              </select>
              <button type="button" class="primary-stamp" onclick={sealTimeCapsule}>
                Seal Capsule
              </button>
            </div>
          </div>
        </div>
      {:else}
        <div class="tray-body ritual-grid">
          <div class="ritual-card">
            <strong>＋ Continuation Washi Leaf</strong>
            <p>Need more paper for today? Stitch an extra folded leaf onto this spread.</p>
            <button type="button" class="mini-btn" onclick={appendContinuationLeaf}>
              Add Leaf #{entry.extra_pages.length + 2}
            </button>
          </div>

          <div class="ritual-card">
            <strong>栞 Crimson Silk Ribbon</strong>
            <p>Pin this spread with the silk ribbon so you can return to it from the Index.</p>
            <button type="button" class="mini-btn" onclick={() => onToggleBookmark(!entry.is_bookmarked)}>
              {entry.is_bookmarked ? 'Unpin Silk Ribbon' : 'Pin Silk Ribbon'}
            </button>
          </div>

          <div class="ritual-card">
            <strong>＋ Fresh Daily Spread</strong>
            <p>Bind a brand-new blank spread at the end of this volume.</p>
            <button type="button" class="mini-btn" onclick={onNewSpread}>
              Bind New Spread
            </button>
          </div>

          <div class="ritual-card burn-card">
            <strong>火 Impermanence ("Let Go") Ritual</strong>
            <p>Dissolve a heavy vent spread into ash &amp; incense smoke.</p>
            <label class="wipe-check">
              <input type="checkbox" bind:checked={burnHardWipe} />
              <span>Permanently wipe text &amp; attachments</span>
            </label>
            <button
              type="button"
              class="primary-stamp"
              disabled={burning}
              onclick={() => void confirmBurn()}
            >
              {burning ? 'Turning to Ash...' : 'Ignite & Let Go'}
            </button>
          </div>
        </div>
      {/if}
    </section>
  {/if}

  <!-- Slim Lacquered Suzuribako Bottom Rail (Always 1-Click Discoverable!) -->
  <div class="lacquer-rail">
    <div class="rail-charms">
      <button
        type="button"
        class={['charm-btn', activeDrawer === 'heart' && 'active']}
        onclick={() => toggleDrawer('heart')}
      >
        <b>心</b>
        <span>Emotions</span>
      </button>
      <button
        type="button"
        class={['charm-btn', activeDrawer === 'insert' && 'active']}
        onclick={() => toggleDrawer('insert')}
      >
        <b>貼</b>
        <span>Photo · Note · Voice · Brush</span>
      </button>
      <button
        type="button"
        class={['charm-btn', activeDrawer === 'seal' && 'active']}
        onclick={() => toggleDrawer('seal')}
      >
        <b>印</b>
        <span>Seal · Flap · Capsule</span>
      </button>
      <button
        type="button"
        class={['charm-btn', activeDrawer === 'ritual' && 'active']}
        onclick={() => toggleDrawer('ritual')}
      >
        <b>火</b>
        <span>Leaf · Burn Ritual</span>
      </button>
    </div>

    <div class="rail-right">
      <div class="ascii-mode-toggle" aria-label="ASCII render style">
        <button
          type="button"
          class={['mode-pill', asciiMode === 'braille' && 'active']}
          onclick={() => onChangeAsciiMode('braille')}
          title="8× Sub-Pixel Braille Engraving"
        >
          Braille 8×
        </button>
        <button
          type="button"
          class={['mode-pill', asciiMode === 'directional' && 'active']}
          onclick={() => onChangeAsciiMode('directional')}
          title="Sobel Directional Calligraphic ASCII"
        >
          ASCII
        </button>
        <button
          type="button"
          class={['mode-pill', asciiMode === 'kanji' && 'active']}
          onclick={() => onChangeAsciiMode('kanji')}
          title="SUTRA Optical-Density Kanji-Wash"
        >
          漢字 Wash
        </button>
      </div>

      <button
        type="button"
        class="sound-btn"
        onclick={toggleSound}
        title={soundOn ? 'Mute tactile paper sounds' : 'Enable tactile paper sounds'}
      >
        {soundOn ? '♪ Sound' : '× Muted'}
      </button>
    </div>
  </div>
</div>

<style>
  .suzuribako-dock {
    position: relative;
    z-index: 30;
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding-top: 4px;
  }

  .lacquer-rail {
    width: 100%;
    max-width: 1120px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    padding: 6px 12px;
    background: linear-gradient(180deg, rgba(35, 22, 15, 0.94), rgba(20, 12, 8, 0.98));
    border: 1px solid rgba(206, 170, 108, 0.34);
    border-radius: 5px;
    box-shadow:
      0 10px 24px rgba(0, 0, 0, 0.55),
      inset 0 1px 0 rgba(255, 232, 194, 0.12);
    color: #efe2cc;
  }

  .rail-charms {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .charm-btn {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 5px 11px;
    background: rgba(255, 245, 228, 0.05);
    border: 1px solid rgba(212, 178, 120, 0.24);
    border-radius: 3px;
    color: #f2e5cf;
    font-family: var(--font-serif);
    font-size: 0.77rem;
    cursor: pointer;
    transition: background 0.16s ease, border-color 0.16s ease, transform 0.14s ease;
  }

  .charm-btn b {
    color: #df5b4f;
    font-size: 0.9rem;
  }

  .charm-btn:hover,
  .charm-btn.active {
    background: rgba(164, 46, 36, 0.28);
    border-color: rgba(226, 176, 108, 0.65);
    transform: translateY(-1px);
  }

  .rail-right {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .ascii-mode-toggle {
    display: flex;
    border: 1px solid rgba(212, 178, 120, 0.25);
    border-radius: 3px;
    overflow: hidden;
  }

  .mode-pill {
    background: transparent;
    border: none;
    color: rgba(242, 229, 207, 0.7);
    font-family: var(--font-mono);
    font-size: 0.64rem;
    padding: 4px 8px;
    cursor: pointer;
  }

  .mode-pill.active {
    background: rgba(196, 152, 86, 0.3);
    color: #fdf4e3;
  }

  .sound-btn {
    background: transparent;
    border: 1px solid rgba(212, 178, 120, 0.22);
    color: rgba(242, 229, 207, 0.75);
    font-family: var(--font-mono);
    font-size: 0.64rem;
    padding: 4px 8px;
    border-radius: 3px;
    cursor: pointer;
  }

  /* Expandable Lacquered Workbench Drawer */
  .workbench-tray {
    position: absolute;
    bottom: 48px;
    left: 50%;
    transform: translateX(-50%);
    width: min(1040px, 96vw);
    max-height: 330px;
    overflow-y: auto;
    background: linear-gradient(180deg, #271a12 0%, #1a110b 100%);
    border: 1px solid rgba(212, 174, 112, 0.45);
    border-radius: 6px;
    box-shadow: 0 -14px 42px rgba(0, 0, 0, 0.68);
    color: #f3e7d3;
    padding: 14px 18px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .tray-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 1px solid rgba(212, 174, 112, 0.22);
    padding-bottom: 8px;
  }

  .tray-title {
    font-size: 0.9rem;
    letter-spacing: 0.06em;
    color: #f0d7a7;
    font-weight: 600;
  }

  .tray-close {
    background: transparent;
    border: 1px solid rgba(243, 231, 211, 0.24);
    color: #f3e7d3;
    padding: 3px 9px;
    border-radius: 2px;
    font-size: 0.72rem;
    cursor: pointer;
  }

  .tray-body {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .heart-grid,
  .seal-grid {
    display: grid;
    grid-template-columns: 1.1fr 1fr;
    gap: 18px;
  }

  .col {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .sub-label {
    font-family: var(--font-mono);
    font-size: 0.66rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: rgba(240, 215, 167, 0.72);
  }

  .emotion-chips,
  .hanko-presets {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .emo-btn,
  .hanko-opt {
    background: rgba(255, 245, 228, 0.06);
    border: 1px solid rgba(212, 174, 112, 0.22);
    color: #f3e7d3;
    padding: 4px 8px;
    border-radius: 3px;
    font-family: var(--font-serif);
    font-size: 0.74rem;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  .emo-btn.active,
  .hanko-opt.active {
    background: rgba(164, 46, 36, 0.42);
    border-color: #e06154;
  }

  .inline-add {
    display: flex;
    gap: 6px;
    align-items: center;
  }

  .workbench-tray input[type='text'],
  .workbench-tray textarea,
  .workbench-tray select {
    flex: 1;
    background: rgba(12, 8, 5, 0.65);
    border: 1px solid rgba(212, 174, 112, 0.28);
    color: #f6ecdb;
    padding: 6px 8px;
    font-family: var(--font-serif);
    font-size: 0.8rem;
    border-radius: 3px;
    user-select: text;
  }

  .workbench-tray input[type='range'],
  .workbench-tray input[type='checkbox'] {
    accent-color: #c24b3a;
    cursor: pointer;
  }

  .workbench-tray input[type='file'] {
    font-family: var(--font-serif);
    font-size: 0.74rem;
    color: rgba(243, 231, 211, 0.82);
  }

  .workbench-tray input[type='file']::file-selector-button {
    background: rgba(212, 174, 112, 0.16);
    border: 1px solid rgba(212, 174, 112, 0.42);
    color: #f6ecdb;
    padding: 5px 10px;
    margin-right: 10px;
    border-radius: 3px;
    font-family: var(--font-serif);
    font-size: 0.74rem;
    cursor: pointer;
    transition: background 0.15s ease;
  }

  .workbench-tray input[type='file']::file-selector-button:hover {
    background: rgba(168, 46, 36, 0.45);
    border-color: #e06154;
  }

  .short-in {
    max-width: 58px;
    text-align: center;
  }

  .mini-btn {
    background: rgba(212, 174, 112, 0.14);
    border: 1px solid rgba(212, 174, 112, 0.35);
    color: #f3e7d3;
    padding: 5px 10px;
    border-radius: 3px;
    font-size: 0.74rem;
    cursor: pointer;
    white-space: nowrap;
  }

  .mini-btn.selected {
    background: rgba(164, 46, 36, 0.48);
    border-color: #e06154;
  }

  .primary-stamp {
    background: linear-gradient(180deg, #a82e24, #842018);
    border: 1px solid rgba(255, 224, 184, 0.38);
    color: #fdf6e9;
    padding: 6px 14px;
    border-radius: 3px;
    font-family: var(--font-serif);
    font-size: 0.78rem;
    cursor: pointer;
    white-space: nowrap;
  }

  .primary-stamp:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .active-blends {
    display: flex;
    flex-direction: column;
    gap: 5px;
    max-height: 112px;
    overflow-y: auto;
  }

  .blend-slider {
    display: grid;
    grid-template-columns: 96px 1fr 36px 22px;
    align-items: center;
    gap: 8px;
    font-size: 0.75rem;
  }

  .blend-name {
    text-transform: capitalize;
  }

  .blend-pct {
    font-family: var(--font-mono);
    font-size: 0.68rem;
  }

  .x-btn {
    background: none;
    border: none;
    color: #e0766c;
    cursor: pointer;
  }

  .vital-sliders {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    font-size: 0.72rem;
  }

  .vital-sliders label {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .tag-pills {
    display: flex;
    gap: 5px;
    flex-wrap: wrap;
  }

  .tag-rm {
    background: rgba(255, 245, 228, 0.08);
    border: 1px solid rgba(212, 174, 112, 0.25);
    color: #e6d2ae;
    font-family: var(--font-mono);
    font-size: 0.66rem;
    padding: 2px 7px;
    border-radius: 2px;
    cursor: pointer;
  }

  .tool-switcher {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .sub-tabs,
  .side-toggle {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.74rem;
  }

  .sub-tab {
    background: transparent;
    border: 1px solid rgba(212, 174, 112, 0.24);
    color: rgba(243, 231, 211, 0.76);
    padding: 5px 10px;
    border-radius: 3px;
    font-family: var(--font-serif);
    font-size: 0.75rem;
    cursor: pointer;
  }

  .sub-tab.active {
    background: rgba(212, 174, 112, 0.24);
    color: #fff6e5;
    border-color: #d4ae70;
  }

  .photo-studio {
    display: grid;
    grid-template-columns: 270px 1fr;
    gap: 14px;
    align-items: start;
  }

  .photo-controls {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .contrast-ctl {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 0.72rem;
  }

  .ascii-preview {
    margin: 0;
    height: 170px;
    overflow: auto;
    padding: 10px;
    background: #ebe0c9;
    color: #1f1812;
    font-family: var(--font-mono);
    font-size: 0.56rem;
    line-height: 1.05;
    border: 1px solid #b59a6e;
    border-radius: 3px;
  }

  .fusen-studio,
  .voice-studio,
  .doodle-studio {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .fusen-colors {
    display: flex;
    gap: 8px;
  }

  .fusen-dot {
    padding: 4px 10px;
    border-radius: 3px;
    border: 1px solid rgba(0, 0, 0, 0.25);
    color: #211913;
    font-size: 0.72rem;
    text-transform: capitalize;
    cursor: pointer;
  }

  .fusen-dot.ochre { background: #e8cfa0; }
  .fusen-dot.sage { background: #c8d6bd; }
  .fusen-dot.blush { background: #e8c4be; }
  .fusen-dot.indigo { background: #c4cfde; }
  .fusen-dot.selected { outline: 2px solid #f0d7a7; }

  .waveform-preview {
    font-family: var(--font-mono);
    font-size: 1.35rem;
    letter-spacing: 0.14em;
    color: #e47164;
    padding: 12px;
    background: rgba(0, 0, 0, 0.35);
    border: 1px solid rgba(212, 174, 112, 0.25);
    text-align: center;
  }

  .doodle-bar {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  .doodle-pad {
    width: 100%;
    height: 130px;
    background: #ebe0c9;
    border: 1px solid #b59a6e;
    border-radius: 3px;
    cursor: crosshair;
  }

  .ritual-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
  }

  .ritual-card {
    background: rgba(255, 245, 228, 0.05);
    border: 1px solid rgba(212, 174, 112, 0.22);
    padding: 10px 12px;
    border-radius: 4px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 7px;
  }

  .ritual-card p,
  .hint-text {
    margin: 0;
    font-size: 0.73rem;
    color: rgba(243, 231, 211, 0.7);
    line-height: 1.4;
  }

  .burn-card {
    border-color: rgba(181, 50, 42, 0.55);
  }

  .wipe-check {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.7rem;
  }
</style>
