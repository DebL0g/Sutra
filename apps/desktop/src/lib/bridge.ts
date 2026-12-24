import { invoke } from '@tauri-apps/api/core';
import {
  renderFallbackSumiScene,
  type AsciiSceneFrame,
  type InkLayer,
  type SumiSceneKind,
} from './sumiFallback';

export type { AsciiSceneFrame, InkLayer, SumiSceneKind };

export type BookTheme =
  | 'washi_ink'
  | 'midnight_obsidian'
  | 'indigo_silk'
  | 'bamboo_scroll';

export type CoverFabric =
  | 'charcoal_silk'
  | 'indigo_cloth'
  | 'vermilion_brocade'
  | 'moss_linen'
  | 'raw_hemp';

export type EmotionKind =
  | 'serenity'
  | 'clarity'
  | 'quiet_hope'
  | 'gratitude'
  | 'joy'
  | 'wonder'
  | 'melancholy'
  | 'longing'
  | 'exhaustion'
  | 'grief'
  | 'anxiety'
  | 'restless'
  | 'quiet_anger'
  | 'custom';

export type WindowMode = 'closed' | 'open' | 'shelf';

export interface CoreStatus {
  app_name: string;
  core_version: string;
  protocol_version: number;
  default_theme: BookTheme;
  available_themes: BookTheme[];
}

export interface Book {
  id: string;
  title: string;
  subtitle: string;
  theme: BookTheme;
  cover_fabric: CoverFabric;
  seal_inscription: string;
  cover_ascii: string;
  sort_order: number;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface EmotionWeight {
  kind: EmotionKind;
  label: string | null;
  intensity: number;
}

export interface EmotionBlendSummary {
  dominant: EmotionKind | null;
  valence: number;
  arousal: number;
  scene: SumiSceneKind;
  scene_intensity: number;
}

export interface HankoStamp {
  glyph: string;
  caption: string | null;
  stamped_at: string;
}

export interface ContinuationPage {
  page_number: number;
  body: string;
}

export interface SpreadEntry {
  id: string;
  book_id: string;
  entry_date: string;
  title: string;
  day_narrative: string;
  truth_narrative: string;
  extra_pages: ContinuationPage[];
  emotions: EmotionWeight[];
  energy_level: number | null;
  calm_level: number | null;
  body_feel: string;
  hanko_stamp: HankoStamp | null;
  sealed_flap: string | null;
  time_capsule_unlock_at: string | null;
  is_bookmarked: boolean;
  burned_at: string | null;
  tags: string[];
  version: number;
  created_at: string;
  updated_at: string;
}

export interface SpreadBundle {
  entry: SpreadEntry;
  emotion_summary: EmotionBlendSummary;
}

export interface SearchHit {
  entry_id: string;
  book_id: string;
  entry_date: string;
  title: string;
  snippet: string;
  rank: number;
}

export interface CreateBookRequest {
  title: string;
  subtitle: string;
  theme: BookTheme;
  cover_fabric: CoverFabric;
  seal_inscription?: string;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__);
}

export const FALLBACK_STATUS: CoreStatus = {
  app_name: 'SUTRA',
  core_version: '0.1.0-web-preview',
  protocol_version: 1,
  default_theme: 'washi_ink',
  available_themes: [
    'washi_ink',
    'midnight_obsidian',
    'indigo_silk',
    'bamboo_scroll',
  ],
};

// ---------------------------------------------------------------------------
// Stateful in-memory web preview fallback (mirrors Tauri's seeded SQLite shelf)
// ---------------------------------------------------------------------------

function sceneForEmotion(kind: EmotionKind | null): SumiSceneKind {
  switch (kind) {
    case 'quiet_hope':
    case 'gratitude':
      return 'temple_lantern';
    case 'melancholy':
    case 'longing':
      return 'bamboo_rain';
    case 'joy':
    case 'wonder':
      return 'koi_ripples';
    case 'exhaustion':
    case 'grief':
      return 'incense_smoke';
    case 'anxiety':
    case 'restless':
    case 'quiet_anger':
      return 'storm_ink';
    default:
      return 'mist_mountains';
  }
}

function summarizeEmotions(emotions: EmotionWeight[]): EmotionBlendSummary {
  if (emotions.length === 0) {
    return {
      dominant: null,
      valence: 0,
      arousal: 0.2,
      scene: 'mist_mountains',
      scene_intensity: 0.35,
    };
  }
  const dominant = emotions.reduce((best, cur) =>
    cur.intensity > best.intensity ? cur : best,
  );
  const avg = emotions.reduce((acc, e) => acc + e.intensity, 0) / (emotions.length * 100);
  return {
    dominant: dominant.kind,
    valence: 0.3,
    arousal: 0.4,
    scene: sceneForEmotion(dominant.kind),
    scene_intensity: Math.max(0.15, Math.min(1, avg)),
  };
}

function createInitialMockState(): { books: Book[]; entries: SpreadEntry[] } {
  const now = new Date().toISOString();
  const books: Book[] = [
    {
      id: 'book-daily-chronicle',
      title: 'Daily Chronicle',
      subtitle: 'Ink & Quiet Reflection',
      theme: 'washi_ink',
      cover_fabric: 'charcoal_silk',
      seal_inscription: '経',
      cover_ascii: '',
      sort_order: 0,
      is_archived: false,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'book-midnight-dreams',
      title: 'Midnight Dream Scroll',
      subtitle: 'Nocturnes & Lantern Thoughts',
      theme: 'midnight_obsidian',
      cover_fabric: 'indigo_cloth',
      seal_inscription: '夢',
      cover_ascii: '',
      sort_order: 1,
      is_archived: false,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'book-unsent-letters',
      title: 'Unsent Letters',
      subtitle: 'Things Spoken Only to Paper',
      theme: 'bamboo_scroll',
      cover_fabric: 'vermilion_brocade',
      seal_inscription: '心',
      cover_ascii: '',
      sort_order: 2,
      is_archived: false,
      created_at: now,
      updated_at: now,
    },
  ];

  const entries: SpreadEntry[] = [
    {
      id: 'entry-rain-screen',
      book_id: 'book-daily-chronicle',
      entry_date: '2026-12-23',
      title: 'First Rain Against the Paper Screen',
      day_narrative:
        'Brewed roasted hojicha early in the morning and listened to rain gather along the eaves. Spent the afternoon sketching ideas for a quieter way to keep track of time.',
      truth_narrative:
        "Beneath the surface calm, I noticed how much lighter my chest felt once I stopped rushing the afternoon. Some days don't need an achievement to matter.",
      extra_pages: [],
      emotions: [
        { kind: 'serenity', label: null, intensity: 76 },
        { kind: 'melancholy', label: null, intensity: 52 },
      ],
      energy_level: 58,
      calm_level: 84,
      body_feel: 'Warm tea in cold hands, shoulders finally dropping.',
      hanko_stamp: { glyph: '静', caption: 'Stillness', stamped_at: now },
      sealed_flap: null,
      time_capsule_unlock_at: null,
      is_bookmarked: true,
      burned_at: null,
      tags: ['rain', 'tea', 'quiet'],
      version: 1,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'entry-lantern-dusk',
      book_id: 'book-daily-chronicle',
      entry_date: '2026-12-24',
      title: 'Lantern Glow at Dusk',
      day_narrative:
        'Opened a fresh thread-bound volume today. Walked outside just as dusk settled into deep indigo and the street lamps flickered awake.',
      truth_narrative:
        'Honestly? A mix of quiet hope and tired determination. Writing both sides down—what happened and how it actually felt—makes the day feel whole.',
      extra_pages: [],
      emotions: [
        { kind: 'quiet_hope', label: null, intensity: 82 },
        { kind: 'gratitude', label: null, intensity: 64 },
        { kind: 'exhaustion', label: null, intensity: 38 },
      ],
      energy_level: 66,
      calm_level: 76,
      body_feel: 'Steady breath, eyes slightly heavy, mind clear.',
      hanko_stamp: { glyph: '灯', caption: 'Lantern', stamped_at: now },
      sealed_flap: null,
      time_capsule_unlock_at: null,
      is_bookmarked: false,
      burned_at: null,
      tags: ['dusk', 'beginning'],
      version: 1,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'entry-koi-ice',
      book_id: 'book-midnight-dreams',
      entry_date: '2026-12-24',
      title: 'Koi Beneath Thin Ice',
      day_narrative:
        'Dreamed of a silent courtyard pond lit only by red paper lanterns drifting above dark water.',
      truth_narrative:
        'Woke up carrying a strange wonder that lingered for an hour—like remembering a place I have never visited.',
      extra_pages: [],
      emotions: [
        { kind: 'wonder', label: null, intensity: 84 },
        { kind: 'longing', label: null, intensity: 45 },
      ],
      energy_level: 48,
      calm_level: 88,
      body_feel: 'Weightless, half-awake.',
      hanko_stamp: { glyph: '夢', caption: 'Dream', stamped_at: now },
      sealed_flap: null,
      time_capsule_unlock_at: null,
      is_bookmarked: false,
      burned_at: null,
      tags: ['dream', 'koi'],
      version: 1,
      created_at: now,
      updated_at: now,
    },
  ];

  return { books, entries };
}

let mockState = createInitialMockState();

export function resetMockState(): void {
  mockState = createInitialMockState();
}

export async function fetchCoreStatus(): Promise<CoreStatus> {
  if (!isTauriRuntime()) {
    return FALLBACK_STATUS;
  }
  return invoke<CoreStatus>('get_core_status');
}

export async function listBooks(): Promise<Book[]> {
  if (!isTauriRuntime()) {
    return mockState.books.map((b) => ({ ...b }));
  }
  return invoke<Book[]>('list_books');
}

export async function createBook(req: CreateBookRequest): Promise<Book> {
  if (!isTauriRuntime()) {
    const now = new Date().toISOString();
    const id = `book-${Date.now()}-${mockState.books.length}`;
    const book: Book = {
      id,
      title: req.title.trim(),
      subtitle: req.subtitle.trim(),
      theme: req.theme,
      cover_fabric: req.cover_fabric,
      seal_inscription: (req.seal_inscription?.trim() || '経').slice(0, 2),
      cover_ascii: '',
      sort_order: mockState.books.length,
      is_archived: false,
      created_at: now,
      updated_at: now,
    };
    mockState.books.push(book);
    mockState.entries.push({
      id: `entry-${Date.now()}`,
      book_id: id,
      entry_date: now.slice(0, 10),
      title: '',
      day_narrative: '',
      truth_narrative: '',
      extra_pages: [],
      emotions: [],
      energy_level: null,
      calm_level: null,
      body_feel: '',
      hanko_stamp: null,
      sealed_flap: null,
      time_capsule_unlock_at: null,
      is_bookmarked: false,
      burned_at: null,
      tags: [],
      version: 1,
      created_at: now,
      updated_at: now,
    });
    return { ...book };
  }
  return invoke<Book>('create_book', { req });
}

export async function updateBookTheme(bookId: string, theme: BookTheme): Promise<Book> {
  if (!isTauriRuntime()) {
    const found = mockState.books.find((b) => b.id === bookId);
    if (!found) {
      throw new Error('Book not found');
    }
    found.theme = theme;
    found.updated_at = new Date().toISOString();
    return { ...found };
  }
  return invoke<Book>('update_book_theme', { bookId, theme });
}

export async function listEntriesForBook(bookId: string): Promise<SpreadBundle[]> {
  if (!isTauriRuntime()) {
    return mockState.entries
      .filter((e) => e.book_id === bookId)
      .sort((a, b) => a.entry_date.localeCompare(b.entry_date))
      .map((entry) => ({
        entry: structuredClone(entry),
        emotion_summary: summarizeEmotions(entry.emotions),
      }));
  }
  return invoke<SpreadBundle[]>('list_entries_for_book', { bookId });
}

export async function createSpreadEntry(
  bookId: string,
  entryDate?: string,
): Promise<SpreadBundle> {
  if (!isTauriRuntime()) {
    const now = new Date().toISOString();
    const entry: SpreadEntry = {
      id: `entry-${Date.now()}-${mockState.entries.length}`,
      book_id: bookId,
      entry_date: entryDate ?? now.slice(0, 10),
      title: '',
      day_narrative: '',
      truth_narrative: '',
      extra_pages: [],
      emotions: [],
      energy_level: null,
      calm_level: null,
      body_feel: '',
      hanko_stamp: null,
      sealed_flap: null,
      time_capsule_unlock_at: null,
      is_bookmarked: false,
      burned_at: null,
      tags: [],
      version: 1,
      created_at: now,
      updated_at: now,
    };
    mockState.entries.push(entry);
    return {
      entry: structuredClone(entry),
      emotion_summary: summarizeEmotions(entry.emotions),
    };
  }
  return invoke<SpreadBundle>('create_spread_entry', {
    bookId,
    entryDate: entryDate ?? null,
  });
}

export async function saveSpreadEntry(entry: SpreadEntry): Promise<SpreadBundle> {
  if (!isTauriRuntime()) {
    const updated: SpreadEntry = {
      ...structuredClone(entry),
      version: entry.version + 1,
      updated_at: new Date().toISOString(),
    };
    const idx = mockState.entries.findIndex((e) => e.id === entry.id);
    if (idx >= 0) {
      mockState.entries[idx] = updated;
    } else {
      mockState.entries.push(updated);
    }
    return {
      entry: structuredClone(updated),
      emotion_summary: summarizeEmotions(updated.emotions),
    };
  }
  return invoke<SpreadBundle>('save_spread_entry', { entry });
}

export async function toggleEntryBookmark(
  entryId: string,
  bookmarked: boolean,
): Promise<boolean> {
  if (!isTauriRuntime()) {
    const found = mockState.entries.find((e) => e.id === entryId);
    if (!found) return false;
    found.is_bookmarked = bookmarked;
    return true;
  }
  return invoke<boolean>('toggle_entry_bookmark', { entryId, bookmarked });
}

export async function searchEntries(
  query: string,
  bookId?: string,
): Promise<SearchHit[]> {
  if (!isTauriRuntime()) {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return mockState.entries
      .filter((e) => (!bookId || e.book_id === bookId) && !e.burned_at)
      .filter((e) => {
        const hay = `${e.title} ${e.day_narrative} ${e.truth_narrative} ${e.tags.join(' ')}`.toLowerCase();
        return hay.includes(q);
      })
      .map((e, i) => ({
        entry_id: e.id,
        book_id: e.book_id,
        entry_date: e.entry_date,
        title: e.title,
        snippet: e.day_narrative.slice(0, 90),
        rank: i,
      }));
  }
  return invoke<SearchHit[]>('search_entries', {
    query,
    bookId: bookId ?? null,
  });
}

export async function renderSumiScene(
  scene: SumiSceneKind,
  width: number,
  height: number,
  frame: number,
  intensity: number,
): Promise<AsciiSceneFrame> {
  if (!isTauriRuntime()) {
    return renderFallbackSumiScene(scene, width, height, frame, intensity);
  }
  return invoke<AsciiSceneFrame>('render_sumi_scene', {
    scene,
    width,
    height,
    frame,
    intensity,
  });
}

export async function setBookWindowMode(mode: WindowMode): Promise<void> {
  if (!isTauriRuntime()) {
    return;
  }
  await invoke('set_book_window_mode', { mode });
}

export async function minimizeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().minimize();
}

export async function closeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().close();
}
