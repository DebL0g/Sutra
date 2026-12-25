/**
 * Everyday Real-Life Moods & Okami x Eastward Edo Animal/Nature Artwork Catalog.
 * Zero ASCII, zero clunky stamps — 1-click moods normal people actually use every day!
 */
import type { EmotionKind } from './bridge';

export type EdoArtId =
  | 'dragon'
  | 'dog'
  | 'cat'
  | 'bunny'
  | 'leopard'
  | 'wave'
  | 'tiger'
  | 'birds'
  | 'kitsune'
  | 'yokai';

export interface EdoArtworkSpec {
  id: EdoArtId;
  name: string;
  kanji: string;
  ditherUrl: string;
  badgeUrl: string;
  accentHex: string;
}

export interface EverydayMoodSpec {
  id: string;
  emotion: EmotionKind;
  label: string;
  shortLabel: string;
  hint: string;
  artId: EdoArtId;
}

export const EDO_ARTWORKS: Record<EdoArtId, EdoArtworkSpec> = {
  dragon: {
    id: 'dragon',
    name: 'Cloud Dragon',
    kanji: '雲龍',
    ditherUrl: '/assets/hd2d/art_dragon.png',
    badgeUrl: '/assets/hd2d/badge_dragon.png',
    accentHex: '#a63326',
  },
  dog: {
    id: 'dog',
    name: 'Shiba Inu',
    kanji: '柴犬',
    ditherUrl: '/assets/hd2d/art_dog.png',
    badgeUrl: '/assets/hd2d/badge_dog.png',
    accentHex: '#b4622e',
  },
  cat: {
    id: 'cat',
    name: 'Sleeping Cat',
    kanji: '眠猫',
    ditherUrl: '/assets/hd2d/art_cat.png',
    badgeUrl: '/assets/hd2d/badge_cat.png',
    accentHex: '#8d3a2c',
  },
  bunny: {
    id: 'bunny',
    name: 'Moon Bunny',
    kanji: '白兎',
    ditherUrl: '/assets/hd2d/art_bunny.png',
    badgeUrl: '/assets/hd2d/badge_bunny.png',
    accentHex: '#4f6270',
  },
  leopard: {
    id: 'leopard',
    name: 'Snow Leopard',
    kanji: '雪豹',
    ditherUrl: '/assets/hd2d/art_leopard.png',
    badgeUrl: '/assets/hd2d/badge_leopard.png',
    accentHex: '#3f5362',
  },
  wave: {
    id: 'wave',
    name: 'Great Wave',
    kanji: '浪裏',
    ditherUrl: '/assets/hd2d/art_wave.png',
    badgeUrl: '/assets/hd2d/badge_wave.png',
    accentHex: '#2f4d66',
  },
  tiger: {
    id: 'tiger',
    name: 'Bamboo Tiger',
    kanji: '竹虎',
    ditherUrl: '/assets/hd2d/art_tiger.png',
    badgeUrl: '/assets/hd2d/badge_tiger.png',
    accentHex: '#a33224',
  },
  birds: {
    id: 'birds',
    name: 'Pine & Crane',
    kanji: '松鶴',
    ditherUrl: '/assets/hd2d/art_birds.png',
    badgeUrl: '/assets/hd2d/badge_birds.png',
    accentHex: '#48604a',
  },
  kitsune: {
    id: 'kitsune',
    name: 'Kitsune Foxfire',
    kanji: '狐火',
    ditherUrl: '/assets/hd2d/art_kitsune.png',
    badgeUrl: '/assets/hd2d/badge_kitsune.png',
    accentHex: '#b33827',
  },
  yokai: {
    id: 'yokai',
    name: 'Lantern Yōkai',
    kanji: '百鬼',
    ditherUrl: '/assets/hd2d/art_yokai.png',
    badgeUrl: '/assets/hd2d/badge_yokai.png',
    accentHex: '#9d3629',
  },
};

export const EDO_ARTWORK_LIST: EdoArtworkSpec[] = Object.values(EDO_ARTWORKS);

/**
 * Seven everyday human moods normal people actually use when journaling.
 */
export const EVERYDAY_MOODS: EverydayMoodSpec[] = [
  {
    id: 'great',
    emotion: 'joy',
    label: 'Great',
    shortLabel: 'Great',
    hint: 'A really good day',
    artId: 'dragon',
  },
  {
    id: 'good',
    emotion: 'gratitude',
    label: 'Good',
    shortLabel: 'Good',
    hint: 'Warm & going well',
    artId: 'dog',
  },
  {
    id: 'calm',
    emotion: 'serenity',
    label: 'Calm',
    shortLabel: 'Calm',
    hint: 'Peaceful & steady',
    artId: 'cat',
  },
  {
    id: 'okay',
    emotion: 'quiet_hope',
    label: 'Okay-ish',
    shortLabel: 'Okay-ish',
    hint: 'Neutral / ordinary',
    artId: 'bunny',
  },
  {
    id: 'tired',
    emotion: 'exhaustion',
    label: 'Tired',
    shortLabel: 'Tired',
    hint: 'Low energy / drained',
    artId: 'leopard',
  },
  {
    id: 'not_good',
    emotion: 'melancholy',
    label: 'Not So Good',
    shortLabel: 'Not Good',
    hint: 'Heavy or off',
    artId: 'wave',
  },
  {
    id: 'rough',
    emotion: 'quiet_anger',
    label: 'Rough Day',
    shortLabel: 'Rough',
    hint: 'Hard or frustrating',
    artId: 'tiger',
  },
];

export const QUICK_CONTEXT_TAGS = [
  'grateful',
  'cozy',
  'busy',
  'stressed',
  'proud',
  'anxious',
  'inspired',
  'lonely',
] as const;

export function moodFromEmotions(emotions: Array<{ kind: EmotionKind }>): EverydayMoodSpec {
  for (const emo of emotions) {
    const found = EVERYDAY_MOODS.find((m) => m.emotion === emo.kind);
    if (found) return found;
  }
  return EVERYDAY_MOODS[2]; // default Calm (Sleeping Cat)
}

const COVER_ART_STORAGE_KEY = 'sutra_book_cover_art_v1';
const ENTRY_ART_STORAGE_KEY = 'sutra_entry_art_v1';

const DEFAULT_BOOK_COVERS: EdoArtId[] = ['tiger', 'leopard', 'dragon', 'cat', 'wave', 'birds', 'kitsune'];

function readMap(key: string): Record<string, EdoArtId> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Record<string, EdoArtId>) : {};
  } catch {
    return {};
  }
}

function writeMap(key: string, map: Record<string, EdoArtId>) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function getBookCoverArt(bookId: string, fallbackIndex = 0): EdoArtId {
  const map = readMap(COVER_ART_STORAGE_KEY);
  const stored = map[bookId];
  if (stored && stored in EDO_ARTWORKS) return stored;
  return DEFAULT_BOOK_COVERS[fallbackIndex % DEFAULT_BOOK_COVERS.length];
}

export function setBookCoverArt(bookId: string, artId: EdoArtId): void {
  const map = readMap(COVER_ART_STORAGE_KEY);
  map[bookId] = artId;
  writeMap(COVER_ART_STORAGE_KEY, map);
}

export function getEntryCustomArt(entryId: string): EdoArtId | null {
  const map = readMap(ENTRY_ART_STORAGE_KEY);
  const stored = map[entryId];
  return stored && stored in EDO_ARTWORKS ? stored : null;
}

export function setEntryCustomArt(entryId: string, artId: EdoArtId | null): void {
  const map = readMap(ENTRY_ART_STORAGE_KEY);
  if (artId) {
    map[entryId] = artId;
  } else {
    delete map[entryId];
  }
  writeMap(ENTRY_ART_STORAGE_KEY, map);
}
