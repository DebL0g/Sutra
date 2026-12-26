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

export type AttachmentKind =
  | 'photo_ascii_polaroid'
  | 'voice_memo'
  | 'ink_doodle'
  | 'margin_note';

export type SpreadSide = 'left_day' | 'right_truth';

export type AsciiPhotoStyle =
  | 'sumi_ink_dense'
  | 'woodblock_atkinson'
  | 'floyd_steinberg_ink'
  | 'braille_ultra';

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

export interface Attachment {
  id: string;
  entry_id: string;
  kind: AttachmentKind;
  side: SpreadSide;
  title: string;
  ascii_payload: string | null;
  blob_ref: string | null;
  duration_ms: number | null;
  created_at: string;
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
  attachments: Attachment[];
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

export interface AddAttachmentRequest {
  entry_id: string;
  kind: AttachmentKind;
  side: SpreadSide;
  title: string;
  ascii_payload?: string | null;
  blob_ref?: string | null;
  duration_ms?: number | null;
}

export interface AsciiPhotoOptions {
  width: number;
  style: AsciiPhotoStyle;
  contrast: number;
  brightness: number;
  edge_boost: number;
  invert: boolean;
  char_aspect: number;
}

export interface AsciiPhotoRender {
  width: number;
  height: number;
  style: AsciiPhotoStyle;
  lines: string[];
  ink_levels: number[];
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

export function summarizeEmotions(emotions: EmotionWeight[]): EmotionBlendSummary {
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

function createInitialMockState(): {
  books: Book[];
  entries: SpreadEntry[];
  attachments: Attachment[];
} {
  const now = new Date().toISOString();
  const books: Book[] = [
    {
      id: 'book-daily-chronicle',
      title: 'Daily Chronicle',
      subtitle: 'Ink & Quiet Reflection',
      theme: 'washi_ink',
      cover_fabric: 'indigo_cloth',
      seal_inscription: '経',
      cover_ascii: '',
      sort_order: 0,
      is_archived: false,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'book-andon-dreams',
      title: 'Andon Evening Scroll',
      subtitle: 'Candlelit Nocturnes & Dreams',
      theme: 'midnight_obsidian',
      cover_fabric: 'raw_hemp',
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
      sealed_flap: 'Even when things feel slow, the quiet is where my real voice lives.',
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
      title: 'Plum Blossoms at Dusk',
      day_narrative:
        'Opened a fresh thread-bound volume today. Walked past the courtyard wall as dusk settled into deep indigo and winter plum buds caught the last warm light.',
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
      book_id: 'book-andon-dreams',
      entry_date: '2026-12-24',
      title: 'Raked Gravel Under Candlelight',
      day_narrative:
        'Dreamed of a silent temple rock garden where every raked ripple slowly turned into drifting mist.',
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
      tags: ['dream', 'garden'],
      version: 1,
      created_at: now,
      updated_at: now,
    },
  ];

  const attachments: Attachment[] = [
    {
      id: 'att-fusen-tea',
      entry_id: 'entry-lantern-dusk',
      kind: 'margin_note',
      side: 'left_day',
      title: 'ochre',
      ascii_payload: 'Note to self: steep hojicha for only 45 seconds next time.',
      blob_ref: null,
      duration_ms: null,
      created_at: now,
    },
  ];

  return { books, entries, attachments };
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
        attachments: mockState.attachments
          .filter((a) => a.entry_id === entry.id)
          .map((a) => structuredClone(a)),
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
      attachments: [],
    };
  }
  return invoke<SpreadBundle>('create_spread_entry', {
    bookId,
    entryDate: entryDate ?? null,
  });
}

export async function saveSpreadEntry(entry: SpreadEntry): Promise<SpreadBundle> {
  const plainEntry = JSON.parse(JSON.stringify(entry)) as SpreadEntry;
  if (!isTauriRuntime()) {
    const updated: SpreadEntry = {
      ...plainEntry,
      version: plainEntry.version + 1,
      updated_at: new Date().toISOString(),
    };
    const idx = mockState.entries.findIndex((e) => e.id === plainEntry.id);
    if (idx >= 0) {
      mockState.entries[idx] = updated;
    } else {
      mockState.entries.push(updated);
    }
    return {
      entry: structuredClone(updated),
      emotion_summary: summarizeEmotions(updated.emotions),
      attachments: mockState.attachments
        .filter((a) => a.entry_id === updated.id)
        .map((a) => structuredClone(a)),
    };
  }
  return invoke<SpreadBundle>('save_spread_entry', { entry: plainEntry });
}

export async function addAttachment(req: AddAttachmentRequest): Promise<Attachment> {
  if (!isTauriRuntime()) {
    const attachment: Attachment = {
      id: `att-${Date.now()}-${mockState.attachments.length}`,
      entry_id: req.entry_id,
      kind: req.kind,
      side: req.side,
      title: req.title.trim(),
      ascii_payload: req.ascii_payload ?? null,
      blob_ref: req.blob_ref ?? null,
      duration_ms: req.duration_ms ?? null,
      created_at: new Date().toISOString(),
    };
    mockState.attachments.push(attachment);
    return structuredClone(attachment);
  }
  return invoke<Attachment>('add_attachment', { req });
}

export async function deleteAttachment(attachmentId: string): Promise<boolean> {
  if (!isTauriRuntime()) {
    const before = mockState.attachments.length;
    mockState.attachments = mockState.attachments.filter((a) => a.id !== attachmentId);
    return mockState.attachments.length < before;
  }
  return invoke<boolean>('delete_attachment', { attachmentId });
}

export async function convertPhotoToAscii(
  bytes: Uint8Array,
  options: AsciiPhotoOptions,
): Promise<AsciiPhotoRender> {
  if (!isTauriRuntime()) {
    // Deterministic crisp ASCII fallback for browser preview / tests.
    const w = Math.max(16, Math.min(80, options.width));
    const h = Math.max(8, Math.round(w * 0.45));
    const ramp = ' .:-=+*#%@';
    const lines: string[] = [];
    const ink_levels: number[] = [];
    for (let y = 0; y < h; y++) {
      let row = '';
      for (let x = 0; x < w; x++) {
        const sample = bytes[(y * w + x) % Math.max(1, bytes.length)] ?? 128;
        const lum = ((sample / 255 - 0.5) * options.contrast + 0.5 + options.brightness);
        const ink = Math.max(0, Math.min(1, options.invert ? lum : 1 - lum));
        const idx = Math.min(ramp.length - 1, Math.round(ink * (ramp.length - 1)));
        row += ramp[idx];
        ink_levels.push(Math.round(ink * 255));
      }
      lines.push(row);
    }
    return { width: w, height: h, style: options.style, lines, ink_levels };
  }
  return invoke<AsciiPhotoRender>('convert_photo_to_ascii', {
    bytes: Array.from(bytes),
    options,
  });
}

export async function burnSpreadEntry(entryId: string, hardWipe: boolean): Promise<boolean> {
  if (!isTauriRuntime()) {
    const found = mockState.entries.find((e) => e.id === entryId);
    if (!found) return false;
    found.burned_at = new Date().toISOString();
    if (hardWipe) {
      found.day_narrative = '';
      found.truth_narrative = '';
      found.extra_pages = [];
      found.body_feel = '';
      found.sealed_flap = null;
      found.tags = [];
      mockState.attachments = mockState.attachments.filter((a) => a.entry_id !== entryId);
    }
    return true;
  }
  return invoke<boolean>('burn_spread_entry', { entryId, hardWipe });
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

export async function renderBurnRitual(
  width: number,
  height: number,
  progress: number,
  seed: number,
): Promise<AsciiSceneFrame> {
  if (!isTauriRuntime()) {
    const clamped = Math.max(0, Math.min(1, progress));
    const burnRow = Math.round(height * (1 - clamped));
    const lines: string[] = [];
    for (let y = 0; y < height; y++) {
      let row = '';
      for (let x = 0; x < width; x++) {
        if (y < burnRow - 1) row += '░';
        else if (y === burnRow - 1 || y === burnRow) row += (x + seed) % 3 === 0 ? '▓' : '▒';
        else row += (x + y + seed) % 7 === 0 ? '·' : ' ';
      }
      lines.push(row);
    }
    return { width, height, lines, layers: [] };
  }
  return invoke<AsciiSceneFrame>('render_burn_ritual', {
    width,
    height,
    progress,
    seed,
  });
}

export async function setBookWindowMode(mode: WindowMode): Promise<void> {
  if (!isTauriRuntime()) {
    return;
  }
  await invoke('set_book_window_mode', { mode });
}

export async function startDragWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke('start_drag_window');
}

export async function toggleMaximizeWindow(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  return invoke<boolean>('toggle_maximize_window');
}

export async function minimizeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().minimize();
}

export interface VaultSyncStatus {
  vault_initialized: boolean;
  vault_unlocked: boolean;
  sync_connected: boolean;
  server_url: string | null;
  account_handle: string | null;
  device_id: string | null;
  pending_ops: number;
  cursor_seq: number;
  last_sync_at: string | null;
}

export interface VaultSetupResponse {
  recovery_key: string;
  status: VaultSyncStatus;
}

export interface SyncConnectRequest {
  server_url: string;
  account_handle: string;
  account_password: string;
  vault_passphrase: string;
  mode: 'register' | 'login';
  device_name?: string;
}

export interface SyncConnectResponse {
  status: VaultSyncStatus;
  recovery_key: string | null;
  pushed: number;
  applied: number;
}

export interface SyncRunResult {
  pushed: number;
  pulled: number;
  applied: number;
  latest_seq: number;
  status: VaultSyncStatus;
}

let mockVaultPassphrase: string | null = null;
let mockRecoveryKey: string | null = null;
let mockVaultStatus: VaultSyncStatus = {
  vault_initialized: false,
  vault_unlocked: false,
  sync_connected: false,
  server_url: null,
  account_handle: null,
  device_id: 'dev-preview-windows',
  pending_ops: 0,
  cursor_seq: 0,
  last_sync_at: null,
};

export function resetMockVaultSync(): void {
  mockVaultPassphrase = null;
  mockRecoveryKey = null;
  mockVaultStatus = {
    vault_initialized: false,
    vault_unlocked: false,
    sync_connected: false,
    server_url: null,
    account_handle: null,
    device_id: 'dev-preview-windows',
    pending_ops: 0,
    cursor_seq: 0,
    last_sync_at: null,
  };
}

export async function getVaultAndSyncStatus(): Promise<VaultSyncStatus> {
  if (!isTauriRuntime()) {
    return structuredClone(mockVaultStatus);
  }
  return invoke<VaultSyncStatus>('get_vault_and_sync_status');
}

export async function setupVaultPassphrase(passphrase: string): Promise<VaultSetupResponse> {
  if (!isTauriRuntime()) {
    if (passphrase.length < 8) {
      throw new Error('vault passphrase must be at least 8 characters long');
    }
    mockVaultPassphrase = passphrase;
    mockRecoveryKey = 'SUTRA-4A9F-82C1-E70B-3D54-91FA-20BE-6C47-D813-F2A0-7E19-B4C8-55D2-A19E-38F0-6B4C-9D21-77AC';
    mockVaultStatus = {
      ...mockVaultStatus,
      vault_initialized: true,
      vault_unlocked: true,
    };
    return {
      recovery_key: mockRecoveryKey,
      status: structuredClone(mockVaultStatus),
    };
  }
  return invoke<VaultSetupResponse>('setup_vault_passphrase', { passphrase });
}

export async function unlockVault(
  secret: string,
  useRecoveryKey = false,
): Promise<VaultSyncStatus> {
  if (!isTauriRuntime()) {
    const ok = useRecoveryKey
      ? secret.trim().toUpperCase() === mockRecoveryKey
      : secret === mockVaultPassphrase;
    if (!ok) {
      throw new Error(useRecoveryKey ? 'recovery key does not match this vault' : 'invalid vault passphrase');
    }
    mockVaultStatus = { ...mockVaultStatus, vault_unlocked: true };
    return structuredClone(mockVaultStatus);
  }
  return invoke<VaultSyncStatus>('unlock_vault', { secret, useRecoveryKey });
}

export async function lockVault(): Promise<VaultSyncStatus> {
  if (!isTauriRuntime()) {
    mockVaultStatus = { ...mockVaultStatus, vault_unlocked: false };
    return structuredClone(mockVaultStatus);
  }
  return invoke<VaultSyncStatus>('lock_vault');
}

export async function connectSyncAccount(req: SyncConnectRequest): Promise<SyncConnectResponse> {
  if (!isTauriRuntime()) {
    if (req.vault_passphrase.length < 8) {
      throw new Error('vault passphrase must be at least 8 characters long');
    }
    let rec: string | null = null;
    if (!mockVaultStatus.vault_initialized) {
      const setup = await setupVaultPassphrase(req.vault_passphrase);
      rec = setup.recovery_key;
    }
    mockVaultStatus = {
      ...mockVaultStatus,
      vault_initialized: true,
      vault_unlocked: true,
      sync_connected: true,
      server_url: req.server_url.trim().replace(/\/+$/, ''),
      account_handle: req.account_handle.trim().toLowerCase(),
      pending_ops: 0,
      cursor_seq: Math.max(1, mockVaultStatus.cursor_seq + 2),
      last_sync_at: new Date().toISOString(),
    };
    return {
      status: structuredClone(mockVaultStatus),
      recovery_key: rec,
      pushed: 2,
      applied: 0,
    };
  }
  return invoke<SyncConnectResponse>('connect_sync_account', { req });
}

export async function syncNow(): Promise<SyncRunResult> {
  if (!isTauriRuntime()) {
    if (!mockVaultStatus.sync_connected) {
      throw new Error('sync server is not connected');
    }
    mockVaultStatus = {
      ...mockVaultStatus,
      pending_ops: 0,
      last_sync_at: new Date().toISOString(),
    };
    return {
      pushed: 0,
      pulled: 0,
      applied: 0,
      latest_seq: mockVaultStatus.cursor_seq,
      status: structuredClone(mockVaultStatus),
    };
  }
  return invoke<SyncRunResult>('sync_now');
}

export async function disconnectSync(): Promise<VaultSyncStatus> {
  if (!isTauriRuntime()) {
    mockVaultStatus = {
      ...mockVaultStatus,
      sync_connected: false,
      server_url: null,
      account_handle: null,
      last_sync_at: null,
      cursor_seq: 0,
    };
    return structuredClone(mockVaultStatus);
  }
  return invoke<VaultSyncStatus>('disconnect_sync');
}

export async function getSyncWsUrl(): Promise<string | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  return invoke<string | null>('get_sync_ws_url');
}

export async function closeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().close();
}
