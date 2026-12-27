<script lang="ts">
  import type { Book, SpreadBundle } from '../lib/bridge';
  import { EVERYDAY_MOODS, moodFromEmotions, type EverydayMood } from '../lib/moods';
  import { playPaperTurnSound } from '../lib/edoAudio';

  export interface AlmanacItem {
    book: Book;
    bundle: SpreadBundle;
  }

  interface Props {
    open: boolean;
    books: Book[];
    items: AlmanacItem[];
    onClose: () => void;
    onJumpToEntry: (bookId: string, entryId: string) => void;
    onSealTimeCapsule: (req: {
      bookId: string;
      title: string;
      body: string;
      daysAhead: number;
    }) => Promise<void>;
  }

  let { open, books, items, onClose, onJumpToEntry, onSealTimeCapsule }: Props = $props();

  function formatLocalDate(d = new Date()): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  let todayKey = $state(formatLocalDate());
  let viewYear = $state(new Date().getFullYear());
  let viewMonth = $state(new Date().getMonth()); // 0..11
  let creatingCapsule = $state(false);
  let capsuleTitle = $state('');
  let capsuleBody = $state('');
  let capsuleDays = $state(30);
  let capsuleBookId = $state('');
  let busy = $state(false);
  let exportNotice = $state<string | null>(null);
  let exportNoticeTimer: ReturnType<typeof setTimeout> | null = null;

  $effect(() => {
    if (open) {
      todayKey = formatLocalDate();
    }
  });

  function buildMarkdownExport(): string {
    const lines: string[] = [
      '# SUTRA (सूत्र / 経) — Journal Archive',
      `Exported: ${new Date().toISOString()}`,
      '',
    ];
    for (const b of books) {
      const bookItems = items.filter((i) => i.book.id === b.id && !i.bundle.entry.burned_at);
      lines.push(`## ${b.seal_inscription} ${b.title}`);
      if (b.subtitle) lines.push(`_${b.subtitle}_`);
      lines.push('');
      for (const item of bookItems) {
        const e = item.bundle.entry;
        if (isSealed(item.bundle)) {
          lines.push(`### ${e.entry_date} — 封 ${e.title || 'Sealed Time Capsule'}`);
          lines.push(`_Sealed until ${e.time_capsule_unlock_at?.slice(0, 10)}_`);
          lines.push('');
          continue;
        }
        const mood = moodFromEmotions(e.emotions);
        lines.push(`### ${e.entry_date} — ${e.title || 'Untitled Leaf'} (${mood.kanji} ${mood.label})`);
        if (e.tags.length > 0) lines.push(`Tags: ${e.tags.map((t) => `#${t}`).join(' ')}`);
        if (e.day_narrative.trim()) {
          lines.push('');
          lines.push('**The Day:**');
          lines.push(e.day_narrative.trim());
        }
        if (e.truth_narrative.trim()) {
          lines.push('');
          lines.push('**How Today Felt:**');
          lines.push(e.truth_narrative.trim());
        }
        const notes = item.bundle.attachments.filter((a) => a.kind === 'margin_note');
        for (const n of notes) {
          lines.push(`> Note: ${n.ascii_payload || n.title}`);
        }
        lines.push('');
      }
    }
    return lines.join('\n');
  }

  function downloadFile(filename: string, content: string, mime: string): void {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Defer revocation so Chromium/WebView2 finishes reading the Blob asynchronously.
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    exportNotice = `Exported ${filename}`;
    if (exportNoticeTimer) clearTimeout(exportNoticeTimer);
    exportNoticeTimer = setTimeout(() => {
      exportNotice = null;
      exportNoticeTimer = null;
    }, 3200);
  }

  function exportMarkdown(): void {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(`sutra-journal-${stamp}.md`, buildMarkdownExport(), 'text/markdown;charset=utf-8');
  }

  function exportJsonBackup(): void {
    const stamp = new Date().toISOString().slice(0, 10);
    const payload = {
      app: 'SUTRA',
      exported_at: new Date().toISOString(),
      books,
      entries: items
        .filter((i) => !i.bundle.entry.burned_at && !isSealed(i.bundle))
        .map((i) => ({
          book_title: i.book.title,
          ...i.bundle,
        })),
    };
    downloadFile(
      `sutra-backup-${stamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    );
  }

  $effect(() => {
    if (books.length > 0 && !capsuleBookId) {
      capsuleBookId = books[0].id;
    }
  });

  const MONTH_NAMES = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];

  function isSealed(bundle: SpreadBundle): boolean {
    const u = bundle.entry.time_capsule_unlock_at;
    if (!u) return false;
    return new Date(u).getTime() > Date.now();
  }

  const byDate = $derived.by(() => {
    const map = new Map<string, AlmanacItem[]>();
    for (const item of items) {
      if (item.bundle.entry.burned_at || isSealed(item.bundle)) continue;
      const list = map.get(item.bundle.entry.entry_date) ?? [];
      list.push(item);
      map.set(item.bundle.entry.entry_date, list);
    }
    return map;
  });

  const sealedCapsules = $derived(
    items.filter((i) => !i.bundle.entry.burned_at && isSealed(i.bundle)),
  );

  const monthPrefix = $derived(
    `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`,
  );

  const moodDistribution = $derived.by(() => {
    const counts = new Map<string, number>();
    let total = 0;
    for (const [dateKey, list] of byDate.entries()) {
      if (!dateKey.startsWith(monthPrefix)) continue;
      for (const item of list) {
        const mood = moodFromEmotions(item.bundle.entry.emotions);
        counts.set(mood.id, (counts.get(mood.id) ?? 0) + 1);
        total++;
      }
    }
    const segments: Array<{ mood: EverydayMood; count: number; pct: number }> = [];
    for (const mood of EVERYDAY_MOODS) {
      const c = counts.get(mood.id) ?? 0;
      if (c > 0 && total > 0) {
        segments.push({ mood, count: c, pct: Math.round((c / total) * 100) });
      }
    }
    return { total, segments };
  });

  const calendarCells = $derived.by(() => {
    const firstDow = new Date(viewYear, viewMonth, 1).getDay();
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{
      day: number | null;
      dateKey: string | null;
      matched: AlmanacItem | null;
      count: number;
      mood: EverydayMood | null;
    }> = [];
    for (let i = 0; i < firstDow; i++) {
      cells.push({ day: null, dateKey: null, matched: null, count: 0, mood: null });
    }
    for (let d = 1; d <= totalDays; d++) {
      const dateKey = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const list = byDate.get(dateKey) ?? [];
      const matched = list.length > 0 ? list[list.length - 1] : null;
      const mood = matched ? moodFromEmotions(matched.bundle.entry.emotions) : null;
      cells.push({ day: d, dateKey, matched, count: list.length, mood });
    }
    return cells;
  });

  function prevMonth(): void {
    playPaperTurnSound();
    if (viewMonth === 0) {
      viewYear -= 1;
      viewMonth = 11;
    } else {
      viewMonth -= 1;
    }
  }

  function nextMonth(): void {
    playPaperTurnSound();
    if (viewMonth === 11) {
      viewYear += 1;
      viewMonth = 0;
    } else {
      viewMonth += 1;
    }
  }

  async function submitCapsule(e: SubmitEvent): Promise<void> {
    e.preventDefault();
    if (!capsuleBookId || (!capsuleTitle.trim() && !capsuleBody.trim())) return;
    busy = true;
    try {
      await onSealTimeCapsule({
        bookId: capsuleBookId,
        title: capsuleTitle.trim() || 'Sealed Future Letter',
        body: capsuleBody.trim(),
        daysAhead: capsuleDays,
      });
      capsuleTitle = '';
      capsuleBody = '';
      creatingCapsule = false;
    } finally {
      busy = false;
    }
  }
</script>

{#if open}
  <div class="koyomi-backdrop" role="dialog" aria-modal="true" aria-label="Koyomi Mood Almanac">
    <div class="koyomi-modal">
      <header class="k-head">
        <div class="k-title-wrap">
          <span class="k-seal" aria-hidden="true">暦</span>
          <div>
            <h2>Koyomi Mood Almanac &amp; Time Capsules</h2>
            <p class="k-sub">DAILY HANKO MOOD CHOPS · SEALED FUTURE LETTERS</p>
          </div>
        </div>
        <button type="button" class="k-close" onclick={onClose} aria-label="Close Almanac">×</button>
      </header>

      <div class="k-body">
        <!-- Left Column: Edo Lunar Calendar Grid -->
        <section class="k-cal-pane">
          <div class="k-month-row">
            <button type="button" class="k-nav" onclick={prevMonth} aria-label="Previous Month">←</button>
            <h3>{MONTH_NAMES[viewMonth]} {viewYear}</h3>
            <button type="button" class="k-nav" onclick={nextMonth} aria-label="Next Month">→</button>
            <span class="k-rhythm">☾ {byDate.size} LEAVES</span>
          </div>

          <div class="k-dow-row">
            <span>SUN</span><span>MON</span><span>TUE</span><span>WED</span><span>THU</span><span>FRI</span><span>SAT</span>
          </div>

          <div class="k-grid">
            {#each calendarCells as cell, idx (idx)}
              {#if cell.day === null || cell.dateKey === null}
                <div class="k-cell empty"></div>
              {:else}
                <button
                  type="button"
                  class={['k-cell', cell.dateKey === todayKey && 'today', cell.matched && 'has-entry']}
                  disabled={!cell.matched}
                  onclick={() => {
                    if (cell.matched) {
                      playPaperTurnSound();
                      onJumpToEntry(cell.matched.book.id, cell.matched.bundle.entry.id);
                      onClose();
                    }
                  }}
                  title={cell.matched ? `${cell.matched.book.title}: ${cell.matched.bundle.entry.title || 'Untitled leaf'}` : cell.dateKey}
                >
                  <span class="k-day-num">{cell.day}</span>
                  {#if cell.mood}
                    <span class="k-chop" style="--chop-col: {cell.mood.swatch};">{cell.mood.kanji}</span>
                  {/if}
                </button>
              {/if}
            {/each}
          </div>

          <div class="k-river-box">
            <div class="k-river-head">
              <strong>Monthly Ink Blend</strong>
              <span>{moodDistribution.total === 0 ? 'No chops this month' : `${moodDistribution.total} stamped days`}</span>
            </div>
            <div class="k-river-bar">
              {#if moodDistribution.segments.length === 0}
                <div class="k-river-empty"></div>
              {:else}
                {#each moodDistribution.segments as seg (seg.mood.id)}
                  <div
                    class="k-river-seg"
                    style="flex: {seg.count}; background: {seg.mood.swatch};"
                    title={`${seg.mood.label}: ${seg.count} (${seg.pct}%)`}
                  ></div>
                {/each}
              {/if}
            </div>
            <small>Click any Kanji-stamped day to jump straight to that leaf.</small>
          </div>
        </section>

        <!-- Right Column: Sealed Time Capsules -->
        <section class="k-cap-pane">
          <div class="k-cap-head">
            <h3>封 Sealed Time Capsules</h3>
            <button
              type="button"
              class="k-seal-btn"
              onclick={() => (creatingCapsule = !creatingCapsule)}
            >
              {creatingCapsule ? 'Cancel' : '+ Seal Letter'}
            </button>
          </div>

          {#if creatingCapsule}
            <form class="k-cap-form" onsubmit={submitCapsule}>
              <label>
                <span>Capsule Title</span>
                <input type="text" bind:value={capsuleTitle} placeholder="Letter to Next Winter" required />
              </label>
              <label>
                <span>Message (Hidden until unlock date)</span>
                <textarea rows="3" bind:value={capsuleBody} placeholder="Write to your future self…" required></textarea>
              </label>
              <div class="k-cap-row">
                <label>
                  <span>Volume</span>
                  <select bind:value={capsuleBookId}>
                    {#each books as b (b.id)}
                      <option value={b.id}>{b.seal_inscription} · {b.title}</option>
                    {/each}
                  </select>
                </label>
                <label>
                  <span>Unlock After</span>
                  <select bind:value={capsuleDays}>
                    <option value={7}>7 Days</option>
                    <option value={30}>30 Days</option>
                    <option value={90}>90 Days</option>
                    <option value={365}>1 Year</option>
                  </select>
                </label>
              </div>
              <button type="submit" class="k-submit-btn" disabled={busy}>
                {busy ? 'Sealing…' : 'Seal Encrypted Capsule 封'}
              </button>
            </form>
          {/if}

          <div class="k-cap-list">
            {#if sealedCapsules.length === 0}
              <p class="k-cap-empty">
                No sealed capsules yet. Lock a letter to your future self — it stays redacted and hidden from search until unlock day.
              </p>
            {:else}
              {#each sealedCapsules as cap (cap.bundle.entry.id)}
                <div class="k-cap-card">
                  <div>
                    <small class="k-cap-kicker">封 SEALED · {cap.book.title.toUpperCase()}</small>
                    <strong>{cap.bundle.entry.title || 'Sealed Future Letter'}</strong>
                    <span class="k-cap-date">
                      Unlocks {(cap.bundle.entry.time_capsule_unlock_at ?? '').slice(0, 10)}
                    </span>
                  </div>
                  <span class="k-cap-stamp" aria-hidden="true">封</span>
                </div>
              {/each}
            {/if}
          </div>

          <div class="k-export-box">
            <strong>Export &amp; Own Your Journal</strong>
            <div class="k-export-btns">
              <button type="button" class="k-exp-btn" onclick={exportMarkdown}>
                ↓ Markdown (.md)
              </button>
              <button type="button" class="k-exp-btn" onclick={exportJsonBackup}>
                ↓ JSON Backup
              </button>
            </div>
            {#if exportNotice}
              <small class="k-exp-ok">✓ {exportNotice}</small>
            {/if}
          </div>
        </section>
      </div>
    </div>
  </div>
{/if}

<style>
  .koyomi-backdrop {
    position: fixed;
    inset: 0;
    z-index: 82;
    background: rgba(14, 10, 8, 0.72);
    backdrop-filter: blur(4px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 18px;
  }

  .koyomi-modal {
    width: min(820px, 95vw);
    max-height: 88vh;
    overflow-y: auto;
    background: #f5ebd8;
    border: 2px solid #18120e;
    box-shadow: 6px 6px 0 rgba(12, 8, 5, 0.55);
    color: #1c1510;
    padding: 18px 20px;
  }

  .k-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-bottom: 12px;
    border-bottom: 1.5px solid #d5c7ad;
    margin-bottom: 14px;
  }

  .k-title-wrap {
    display: flex;
    align-items: center;
    gap: 11px;
  }

  .k-seal {
    width: 34px;
    height: 34px;
    background: #b53b2b;
    color: #f6efe0;
    border: 1.5px solid #18120e;
    display: grid;
    place-items: center;
    font-family: var(--font-brush);
    font-size: 1.15rem;
  }

  .k-head h2 {
    margin: 0;
    font-family: var(--font-brush);
    font-size: 1.35rem;
    font-weight: 500;
  }

  .k-sub {
    margin: 2px 0 0;
    font-family: var(--font-pixel);
    font-size: 0.58rem;
    letter-spacing: 0.08em;
    color: #7a6b5b;
  }

  .k-close {
    width: 30px;
    height: 30px;
    border: 1.5px solid #18120e;
    background: #faf3e4;
    color: #18120e;
    font-size: 1.1rem;
    cursor: pointer;
  }

  .k-body {
    display: grid;
    grid-template-columns: 1.35fr 1fr;
    gap: 18px;
  }

  @media (max-width: 720px) {
    .k-body {
      grid-template-columns: 1fr;
    }
  }

  .k-month-row {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 10px;
  }

  .k-month-row h3 {
    margin: 0;
    flex: 1;
    font-family: var(--font-brush);
    font-size: 1.2rem;
    font-weight: 500;
  }

  .k-nav {
    border: 1.2px solid #18120e;
    background: #faf3e4;
    color: #18120e;
    padding: 3px 8px;
    cursor: pointer;
  }

  .k-rhythm {
    background: #1c1510;
    color: #e8b058;
    font-family: var(--font-pixel);
    font-size: 0.58rem;
    padding: 4px 8px;
  }

  .k-dow-row {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 4px;
    text-align: center;
    font-family: var(--font-pixel);
    font-size: 0.54rem;
    color: #7d6e5e;
    margin-bottom: 5px;
  }

  .k-grid {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 5px;
  }

  .k-cell {
    aspect-ratio: 1 / 0.92;
    border: 1px solid #d5c7ad;
    background: #fbf6ea;
    padding: 3px 4px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    color: #5b4e41;
    cursor: default;
  }

  .k-cell.empty {
    background: transparent;
    border-color: transparent;
  }

  .k-cell.has-entry {
    cursor: pointer;
  }

  .k-cell.has-entry:hover {
    border-color: #18120e;
    background: #f2e5cb;
  }

  .k-cell.today {
    border: 1.8px solid #b53b2b;
    background: #f3e2b8;
  }

  .k-day-num {
    font-size: 0.68rem;
  }

  .k-chop {
    width: 22px;
    height: 22px;
    border: 1.4px solid var(--chop-col);
    color: var(--chop-col);
    display: grid;
    place-items: center;
    font-family: var(--font-brush);
    font-size: 0.85rem;
    line-height: 1;
  }

  .k-river-box {
    margin-top: 12px;
    padding: 10px 12px;
    background: #eee2ca;
    border: 1.4px solid #18120e;
  }

  .k-river-head {
    display: flex;
    justify-content: space-between;
    font-size: 0.78rem;
    margin-bottom: 6px;
  }

  .k-river-bar {
    height: 12px;
    display: flex;
    border: 1px solid #18120e;
    margin-bottom: 5px;
    overflow: hidden;
  }

  .k-river-empty {
    flex: 1;
    background: #d9ccb2;
  }

  .k-river-box small {
    font-size: 0.7rem;
    color: #6a5d4f;
  }

  .k-cap-pane {
    display: flex;
    flex-direction: column;
    gap: 10px;
    border-left: 1.2px dashed #cbbba0;
    padding-left: 16px;
  }

  @media (max-width: 720px) {
    .k-cap-pane {
      border-left: none;
      padding-left: 0;
      border-top: 1.2px dashed #cbbba0;
      padding-top: 12px;
    }
  }

  .k-cap-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .k-cap-head h3 {
    margin: 0;
    font-family: var(--font-brush);
    font-size: 1.05rem;
    font-weight: 500;
  }

  .k-seal-btn {
    border: 1.4px solid #18120e;
    background: #18120e;
    color: #f6efe0;
    padding: 4px 10px;
    font-size: 0.74rem;
    cursor: pointer;
  }

  .k-cap-form {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px;
    background: #eee2ca;
    border: 1.2px solid #18120e;
  }

  .k-cap-form label {
    display: flex;
    flex-direction: column;
    gap: 3px;
    font-size: 0.72rem;
    color: #4f4438;
  }

  .k-cap-form input,
  .k-cap-form textarea,
  .k-cap-form select {
    border: 1.2px solid #18120e;
    background: #fffdf8;
    padding: 5px 7px;
    font-family: inherit;
    font-size: 0.78rem;
    color: #18120e;
  }

  .k-cap-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }

  .k-submit-btn {
    border: 1.4px solid #18120e;
    background: #b53b2b;
    color: #fff;
    padding: 7px 10px;
    font-size: 0.78rem;
    cursor: pointer;
  }

  .k-cap-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .k-cap-empty {
    margin: 0;
    font-size: 0.78rem;
    color: #6b5e50;
    line-height: 1.45;
  }

  .k-cap-card {
    background: #1c1510;
    color: #f6efe0;
    border: 1.4px solid #c9a052;
    padding: 10px 12px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .k-cap-kicker {
    display: block;
    font-family: var(--font-pixel);
    font-size: 0.54rem;
    color: #e8b058;
    margin-bottom: 2px;
  }

  .k-cap-card strong {
    display: block;
    font-family: var(--font-brush);
    font-size: 0.95rem;
    font-weight: 500;
  }

  .k-cap-date {
    display: block;
    font-size: 0.72rem;
    color: rgba(246, 239, 224, 0.72);
  }

  .k-cap-stamp {
    width: 32px;
    height: 32px;
    background: #b53b2b;
    color: #f6efe0;
    display: grid;
    place-items: center;
    font-family: var(--font-brush);
    font-size: 1rem;
    flex-shrink: 0;
  }

  .k-export-box {
    margin-top: auto;
    padding-top: 12px;
    border-top: 1.2px dashed #cbbba0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .k-export-box strong {
    font-family: var(--font-brush);
    font-size: 0.92rem;
    font-weight: 500;
  }

  .k-export-btns {
    display: flex;
    gap: 8px;
  }

  .k-exp-btn {
    flex: 1;
    border: 1.3px solid #18120e;
    background: #faf3e4;
    color: #18120e;
    padding: 6px 8px;
    font-size: 0.74rem;
    cursor: pointer;
  }

  .k-exp-btn:hover {
    background: #18120e;
    color: #f6efe0;
  }

  .k-exp-ok {
    font-size: 0.72rem;
    color: #2f6b55;
  }
</style>
