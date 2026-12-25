import type { EmotionKind } from './bridge';

export type CuteEdoStampId =
  | 'tea_spirit'
  | 'crane_moon'
  | 'black_cat'
  | 'camellia'
  | 'rain_umbrella'
  | 'shiba_nap'
  | 'white_tiger'
  | 'lantern_moth';

export interface EdoFeelingStamp {
  emotion: EmotionKind;
  stampId: CuteEdoStampId;
  label: string;
  kanji: string;
  stampTitle: string;
  accentColor: string;
  tiltDeg: number;
}

/**
 * Eight primary Cute-Edo woodblock feeling stamps inspired by traditional Surimono & Ukiyo-e art.
 * Each feeling stamps an illustrated woodblock charm directly onto the Washi page (no sliders!).
 */
export const EDO_FEELING_STAMPS: EdoFeelingStamp[] = [
  {
    emotion: 'serenity',
    stampId: 'tea_spirit',
    label: 'Serenity',
    kanji: '静茶',
    stampTitle: 'Tea Spirit',
    accentColor: '#c45b4a',
    tiltDeg: -2.5,
  },
  {
    emotion: 'quiet_hope',
    stampId: 'crane_moon',
    label: 'Quiet Hope',
    kanji: '月鶴',
    stampTitle: 'Moon Crane',
    accentColor: '#b98b34',
    tiltDeg: 1.8,
  },
  {
    emotion: 'joy',
    stampId: 'black_cat',
    label: 'Cozy Joy',
    kanji: '福猫',
    stampTitle: 'Silk Neko',
    accentColor: '#b8322a',
    tiltDeg: -1.6,
  },
  {
    emotion: 'gratitude',
    stampId: 'camellia',
    label: 'Gratitude',
    kanji: '椿謝',
    stampTitle: 'Camellia',
    accentColor: '#be3a32',
    tiltDeg: 2.4,
  },
  {
    emotion: 'melancholy',
    stampId: 'rain_umbrella',
    label: 'Rainy Mood',
    kanji: '傘雨',
    stampTitle: 'Wagasa Rain',
    accentColor: '#3f5f73',
    tiltDeg: -2.2,
  },
  {
    emotion: 'exhaustion',
    stampId: 'shiba_nap',
    label: 'Soft Tired',
    kanji: '眠柴',
    stampTitle: 'Napping Shiba',
    accentColor: '#b57b4a',
    tiltDeg: 1.5,
  },
  {
    emotion: 'clarity',
    stampId: 'white_tiger',
    label: 'Spark & Grit',
    kanji: '結虎',
    stampTitle: 'Musubi Knot',
    accentColor: '#b8382c',
    tiltDeg: -1.4,
  },
  {
    emotion: 'longing',
    stampId: 'lantern_moth',
    label: 'Longing',
    kanji: '灯恋',
    stampTitle: 'Dusk Lantern',
    accentColor: '#c25432',
    tiltDeg: 2.1,
  },
];

const SECONDARY_MAP: Record<EmotionKind, EdoFeelingStamp> = {
  serenity: EDO_FEELING_STAMPS[0],
  quiet_hope: EDO_FEELING_STAMPS[1],
  joy: EDO_FEELING_STAMPS[2],
  gratitude: EDO_FEELING_STAMPS[3],
  melancholy: EDO_FEELING_STAMPS[4],
  exhaustion: EDO_FEELING_STAMPS[5],
  clarity: EDO_FEELING_STAMPS[6],
  longing: EDO_FEELING_STAMPS[7],
  wonder: { ...EDO_FEELING_STAMPS[1], emotion: 'wonder', label: 'Wonder', kanji: '驚月' },
  grief: { ...EDO_FEELING_STAMPS[4], emotion: 'grief', label: 'Grief', kanji: '悲雨' },
  anxiety: { ...EDO_FEELING_STAMPS[7], emotion: 'anxiety', label: 'Restless Mist', kanji: '不安' },
  restless: { ...EDO_FEELING_STAMPS[6], emotion: 'restless', label: 'Restless', kanji: '躁風' },
  quiet_anger: { ...EDO_FEELING_STAMPS[2], emotion: 'quiet_anger', label: 'Quiet Ember', kanji: '怒火' },
  custom: { ...EDO_FEELING_STAMPS[3], emotion: 'custom', label: 'Nuance', kanji: '心花' },
};

export function stampForEmotion(kind: EmotionKind): EdoFeelingStamp {
  return SECONDARY_MAP[kind] ?? EDO_FEELING_STAMPS[0];
}

/** Converts 1..100 emotion intensity into 1..5 hand-inked vermilion petals. */
export function intensityToPetals(intensity: number): number {
  return Math.max(1, Math.min(5, Math.round(intensity / 20)));
}

export function petalsToIntensity(petals: number): number {
  return Math.max(20, Math.min(100, petals * 20));
}
