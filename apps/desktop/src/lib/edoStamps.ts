import type { EmotionKind } from './bridge';
import { EDO_BRAILLE_STAMPS } from './edoAsciiStamps';

export interface EdoAsciiStampSpec {
  emotion: EmotionKind;
  label: string;
  kanji: string;
  sealChar: string;
  artworkName: string;
  asciiArt: string;
  tiltDeg: number;
}

/**
 * Eight Heavy High-Render 8-Dot Braille-ASCII Woodblock Emotion Stamps.
 * 100% pure Unicode Braille-ASCII ink etched onto rough burnt Washi — zero pixel art, zero clipart SVGs!
 */
export const EDO_FEELING_STAMPS: EdoAsciiStampSpec[] = [
  {
    emotion: 'serenity',
    label: 'Serenity',
    kanji: '静寂',
    sealChar: '静',
    artworkName: 'Ensō & Ash',
    asciiArt: EDO_BRAILLE_STAMPS.serenity,
    tiltDeg: -1.6,
  },
  {
    emotion: 'quiet_hope',
    label: 'Quiet Hope',
    kanji: '月鶴',
    sealChar: '望',
    artworkName: 'Pine Crane',
    asciiArt: EDO_BRAILLE_STAMPS.quiet_hope,
    tiltDeg: 1.4,
  },
  {
    emotion: 'joy',
    label: 'Warm Joy',
    kanji: '紅梅',
    sealChar: '喜',
    artworkName: 'Winter Plum',
    asciiArt: EDO_BRAILLE_STAMPS.joy,
    tiltDeg: -1.2,
  },
  {
    emotion: 'gratitude',
    label: 'Gratitude',
    kanji: '春謝',
    sealChar: '謝',
    artworkName: 'Plum Bough',
    asciiArt: EDO_BRAILLE_STAMPS.gratitude,
    tiltDeg: 1.8,
  },
  {
    emotion: 'melancholy',
    label: 'Melancholy',
    kanji: '浪愁',
    sealChar: '愁',
    artworkName: 'Great Wave',
    asciiArt: EDO_BRAILLE_STAMPS.melancholy,
    tiltDeg: -1.5,
  },
  {
    emotion: 'exhaustion',
    label: 'Quiet Rest',
    kanji: '枯休',
    sealChar: '休',
    artworkName: 'Dry Stones',
    asciiArt: EDO_BRAILLE_STAMPS.exhaustion,
    tiltDeg: 1.2,
  },
  {
    emotion: 'clarity',
    label: 'Clarity',
    kanji: '雲龍',
    sealChar: '明',
    artworkName: 'Cloud Dragon',
    asciiArt: EDO_BRAILLE_STAMPS.clarity,
    tiltDeg: -1.1,
  },
  {
    emotion: 'longing',
    label: 'Longing',
    kanji: '香恋',
    sealChar: '恋',
    artworkName: 'Smoke Censer',
    asciiArt: EDO_BRAILLE_STAMPS.longing,
    tiltDeg: 1.5,
  },
];

const SECONDARY_MAP: Record<EmotionKind, EdoAsciiStampSpec> = {
  serenity: EDO_FEELING_STAMPS[0],
  quiet_hope: EDO_FEELING_STAMPS[1],
  joy: EDO_FEELING_STAMPS[2],
  gratitude: EDO_FEELING_STAMPS[3],
  melancholy: EDO_FEELING_STAMPS[4],
  exhaustion: EDO_FEELING_STAMPS[5],
  clarity: EDO_FEELING_STAMPS[6],
  longing: EDO_FEELING_STAMPS[7],
  wonder: { ...EDO_FEELING_STAMPS[1], emotion: 'wonder', label: 'Wonder', kanji: '驚月' },
  grief: { ...EDO_FEELING_STAMPS[4], emotion: 'grief', label: 'Grief', kanji: '悲浪' },
  anxiety: { ...EDO_FEELING_STAMPS[7], emotion: 'anxiety', label: 'Mist', kanji: '不安' },
  restless: { ...EDO_FEELING_STAMPS[6], emotion: 'restless', label: 'Restless', kanji: '躁風' },
  quiet_anger: { ...EDO_FEELING_STAMPS[2], emotion: 'quiet_anger', label: 'Ember', kanji: '怒火' },
  custom: { ...EDO_FEELING_STAMPS[3], emotion: 'custom', label: 'Nuance', kanji: '心花' },
};

export function stampForEmotion(kind: EmotionKind): EdoAsciiStampSpec {
  return SECONDARY_MAP[kind] ?? EDO_FEELING_STAMPS[0];
}

export function intensityToPetals(intensity: number): number {
  return Math.max(1, Math.min(5, Math.round(intensity / 20)));
}

export function petalsToIntensity(petals: number): number {
  return Math.max(20, Math.min(100, petals * 20));
}
