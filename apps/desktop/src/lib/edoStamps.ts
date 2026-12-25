import type { EmotionKind } from './bridge';

export interface EdoMedallionStamp {
  emotion: EmotionKind;
  label: string;
  kanji: string;
  sealChar: string;
  artworkName: string;
  medallionUrl: string;
  accentColor: string;
  tiltDeg: number;
}

/**
 * Eight Curated Fine-Art Edo Ink-Wash & Woodblock Medallion Stamps.
 * Each feeling stamps a museum-grade sumi-e & bokashi medallion directly onto your Washi page.
 */
export const EDO_FEELING_STAMPS: EdoMedallionStamp[] = [
  {
    emotion: 'serenity',
    label: 'Serenity',
    kanji: '静寂',
    sealChar: '静',
    artworkName: 'Ensō & Incense',
    medallionUrl: '/assets/medallions/medallion_serenity.jpg',
    accentColor: '#78c9a1',
    tiltDeg: -1.8,
  },
  {
    emotion: 'quiet_hope',
    label: 'Quiet Hope',
    kanji: '月鶴',
    sealChar: '望',
    artworkName: 'Moon & Crane',
    medallionUrl: '/assets/medallions/medallion_hope.jpg',
    accentColor: '#e8c47a',
    tiltDeg: 1.4,
  },
  {
    emotion: 'joy',
    label: 'Warm Joy',
    kanji: '紅梅',
    sealChar: '喜',
    artworkName: 'Crimson Plum',
    medallionUrl: '/assets/medallions/medallion_joy.jpg',
    accentColor: '#e06d62',
    tiltDeg: -1.2,
  },
  {
    emotion: 'gratitude',
    label: 'Gratitude',
    kanji: '春謝',
    sealChar: '謝',
    artworkName: 'Blossom Bough',
    medallionUrl: '/assets/medallions/medallion_gratitude.jpg',
    accentColor: '#d97468',
    tiltDeg: 1.9,
  },
  {
    emotion: 'melancholy',
    label: 'Melancholy',
    kanji: '浪愁',
    sealChar: '愁',
    artworkName: 'Dusk Wave',
    medallionUrl: '/assets/medallions/medallion_melancholy.jpg',
    accentColor: '#7cb4e0',
    tiltDeg: -1.5,
  },
  {
    emotion: 'exhaustion',
    label: 'Quiet Rest',
    kanji: '枯休',
    sealChar: '休',
    artworkName: 'Dry Garden',
    medallionUrl: '/assets/medallions/medallion_exhaustion.jpg',
    accentColor: '#c9a678',
    tiltDeg: 1.1,
  },
  {
    emotion: 'clarity',
    label: 'Clarity',
    kanji: '雲龍',
    sealChar: '明',
    artworkName: 'Cloud Dragon',
    medallionUrl: '/assets/medallions/medallion_clarity.jpg',
    accentColor: '#e0584a',
    tiltDeg: -1.1,
  },
  {
    emotion: 'longing',
    label: 'Longing',
    kanji: '香恋',
    sealChar: '恋',
    artworkName: 'Temple Dusk',
    medallionUrl: '/assets/medallions/medallion_longing.jpg',
    accentColor: '#e09a64',
    tiltDeg: 1.6,
  },
];

const SECONDARY_MAP: Record<EmotionKind, EdoMedallionStamp> = {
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

export function stampForEmotion(kind: EmotionKind): EdoMedallionStamp {
  return SECONDARY_MAP[kind] ?? EDO_FEELING_STAMPS[0];
}

export function intensityToPetals(intensity: number): number {
  return Math.max(1, Math.min(5, Math.round(intensity / 20)));
}

export function petalsToIntensity(petals: number): number {
  return Math.max(20, Math.min(100, petals * 20));
}
