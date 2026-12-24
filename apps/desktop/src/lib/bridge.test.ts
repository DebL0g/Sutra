import { beforeEach, describe, expect, it } from 'vitest';
import {
  FALLBACK_STATUS,
  createBook,
  createSpreadEntry,
  fetchCoreStatus,
  isTauriRuntime,
  listBooks,
  listEntriesForBook,
  renderSumiScene,
  resetMockState,
  saveSpreadEntry,
  searchEntries,
  toggleEntryBookmark,
  updateBookTheme,
} from './bridge';

describe('sutra desktop bridge', () => {
  beforeEach(() => {
    resetMockState();
  });

  it('detects non-tauri browser/test environment cleanly', () => {
    expect(isTauriRuntime()).toBe(false);
  });

  it('returns fallback core status outside Tauri runtime', async () => {
    const status = await fetchCoreStatus();
    expect(status).toEqual(FALLBACK_STATUS);
    expect(status.app_name).toBe('SUTRA');
    expect(status.default_theme).toBe('washi_ink');
    expect(status.available_themes).toContain('midnight_obsidian');
  });

  it('lists seeded Edo books, creates a new book, and switches themes', async () => {
    const initial = await listBooks();
    expect(initial).toHaveLength(3);
    expect(initial[0].title).toBe('Daily Chronicle');

    const created = await createBook({
      title: 'Tea House Notes',
      subtitle: 'Autumn Sketches',
      theme: 'indigo_silk',
      cover_fabric: 'moss_linen',
      seal_inscription: '茶',
    });
    expect(created.title).toBe('Tea House Notes');
    expect(created.seal_inscription).toBe('茶');

    const updated = await updateBookTheme(created.id, 'midnight_obsidian');
    expect(updated.theme).toBe('midnight_obsidian');
  });

  it('saves spread entries, toggles bookmarks, and searches entries', async () => {
    const books = await listBooks();
    const created = await createSpreadEntry(books[0].id, '2026-12-25');
    created.entry.title = 'Cedar Snowfall';
    created.entry.day_narrative = 'Watched snow settle quietly on cedar branches.';
    created.entry.truth_narrative = 'Felt deeply grounded.';

    const saved = await saveSpreadEntry(created.entry);
    expect(saved.entry.version).toBe(2);

    const toggled = await toggleEntryBookmark(saved.entry.id, true);
    expect(toggled).toBe(true);

    const hits = await searchEntries('cedar', books[0].id);
    expect(hits).toHaveLength(1);
    expect(hits[0].title).toBe('Cedar Snowfall');

    const allSpreads = await listEntriesForBook(books[0].id);
    expect(allSpreads.length).toBeGreaterThanOrEqual(3);
  });

  it('renders deterministic animated Sumi-e ASCII frames', async () => {
    const f0 = await renderSumiScene('temple_lantern', 44, 12, 0, 0.7);
    const f5 = await renderSumiScene('temple_lantern', 44, 12, 5, 0.7);
    expect(f0.width).toBe(44);
    expect(f0.height).toBe(12);
    expect(f0.lines).toHaveLength(12);
    expect(f0.layers).toHaveLength(44 * 12);
    expect(f0.lines).not.toEqual(f5.lines);
  });
});
