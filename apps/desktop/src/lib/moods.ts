import type { EmotionKind, EmotionWeight } from './bridge';
import type { EdoArtId } from './edoArtCatalog';

export type EverydayMoodId =
  | 'great'
  | 'good'
  | 'calm'
  | 'okay'
  | 'tired'
  | 'not_good'
  | 'rough';

export interface EverydayMood {
  id: EverydayMoodId;
  label: string;
  shortLabel: string;
  kanji: string;
  hint: string;
  swatch: string;
  artId: EdoArtId;
  backendEmotion: EmotionKind;
  defaultIntensity: number;
  energy: number;
  calm: number;
}

export const EVERYDAY_MOODS: EverydayMood[] = [
  {
    id: 'great',
    label: 'Great',
    shortLabel: 'Great',
    kanji: '晴',
    hint: 'Bright & energized',
    swatch: '#c8553d',
    artId: 'red_fuji',
    backendEmotion: 'joy',
    defaultIntensity: 88,
    energy: 88,
    calm: 74,
  },
  {
    id: 'good',
    label: 'Good',
    shortLabel: 'Good',
    kanji: '和',
    hint: 'Warm & upbeat',
    swatch: '#c98842',
    artId: 'cherry_bullfinch',
    backendEmotion: 'gratitude',
    defaultIntensity: 78,
    energy: 74,
    calm: 78,
  },
  {
    id: 'calm',
    label: 'Calm',
    shortLabel: 'Calm',
    kanji: '静',
    hint: 'Peaceful & steady',
    swatch: '#4f7a6d',
    artId: 'asakusa_cat',
    backendEmotion: 'serenity',
    defaultIntensity: 80,
    energy: 58,
    calm: 90,
  },
  {
    id: 'okay',
    label: 'Okay-ish',
    shortLabel: 'Okay-ish',
    kanji: '平',
    hint: 'Mixed or neutral',
    swatch: '#787266',
    artId: 'tea_spirit',
    backendEmotion: 'quiet_hope',
    defaultIntensity: 55,
    energy: 52,
    calm: 60,
  },
  {
    id: 'tired',
    label: 'Tired',
    shortLabel: 'Tired',
    kanji: '眠',
    hint: 'Drained & low battery',
    swatch: '#576880',
    artId: 'snowy_gorge',
    backendEmotion: 'exhaustion',
    defaultIntensity: 74,
    energy: 28,
    calm: 52,
  },
  {
    id: 'not_good',
    label: 'Not Good',
    shortLabel: 'Not Good',
    kanji: '雨',
    hint: 'Heavy or down',
    swatch: '#3a5772',
    artId: 'shin_ohashi_rain',
    backendEmotion: 'melancholy',
    defaultIntensity: 76,
    energy: 36,
    calm: 38,
  },
  {
    id: 'rough',
    label: 'Rough',
    shortLabel: 'Rough',
    kanji: '嵐',
    hint: 'Overwhelmed or tough',
    swatch: '#8f2d28',
    artId: 'storm_fuji',
    backendEmotion: 'grief',
    defaultIntensity: 82,
    energy: 34,
    calm: 22,
  },
];

export const QUICK_CONTEXT_TAGS: string[] = [
  'grateful',
  'cozy',
  'busy',
  'stressed',
  'proud',
  'anxious',
  'inspired',
  'lonely',
];

export function moodFromEmotions(emotions: EmotionWeight[]): EverydayMood {
  if (!emotions || emotions.length === 0) return EVERYDAY_MOODS[2];
  const primary = [...emotions].sort((a, b) => b.intensity - a.intensity)[0];
  const byCustom = EVERYDAY_MOODS.find(
    (m) => primary.label && primary.label.toLowerCase() === m.label.toLowerCase(),
  );
  if (byCustom) return byCustom;
  const byKind = EVERYDAY_MOODS.find((m) => m.backendEmotion === primary.kind);
  if (byKind) return byKind;
  if (primary.kind === 'wonder' || primary.kind === 'clarity') return EVERYDAY_MOODS[1];
  if (primary.kind === 'anxiety' || primary.kind === 'restless' || primary.kind === 'quiet_anger') {
    return EVERYDAY_MOODS[6];
  }
  if (primary.kind === 'longing') return EVERYDAY_MOODS[5];
  return EVERYDAY_MOODS[2];
}
