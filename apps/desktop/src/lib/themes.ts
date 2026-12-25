import type { BookTheme, CoverFabric, InkLayer, SumiSceneKind } from './bridge';

export interface ThemePalette {
  id: BookTheme;
  name: string;
  kanji: string;
  tagline: string;
  paperBase: string;
  paperEdge: string;
  paperTint: string;
  paperGutter: string;
  paperRule: string;
  inkPrimary: string;
  inkMuted: string;
  inkMist: string;
  vermilion: string;
  emberGold: string;
  boardBg: string;
  boardRim: string;
  pageStack: string;
  shadowColor: string;
  isDark: boolean;
}

export interface FabricStyle {
  id: CoverFabric;
  name: string;
  base: string;
  accent: string;
  stitch: string;
  border: string;
  textureUrl: string;
  tintOverlay: string;
  lightCover?: boolean;
}

/**
 * Four rough, aged, smoke-singed Edo paper palettes (zero glossy dark mode).
 */
export const BOOK_THEMES: Record<BookTheme, ThemePalette> = {
  washi_ink: {
    id: 'washi_ink',
    name: 'Singed Kōzo',
    kanji: '焼楮',
    tagline: 'Rough smoke-aged mulberry paper & heavy pine-soot sumi',
    paperBase: '#e3d2b0',
    paperEdge: '#b79c72',
    paperTint: 'rgba(196, 166, 118, 0.14)',
    paperGutter: 'rgba(38, 24, 12, 0.38)',
    paperRule: 'rgba(54, 38, 22, 0.18)',
    inkPrimary: '#1a130e',
    inkMuted: '#4e3b28',
    inkMist: '#7b654c',
    vermilion: '#9b291e',
    emberGold: '#996a22',
    boardBg: '#23353a',
    boardRim: '#9f855c',
    pageStack: '#c2ab83',
    shadowColor: 'rgba(18, 11, 6, 0.44)',
    isDark: false,
  },
  bamboo_scroll: {
    id: 'bamboo_scroll',
    name: 'Charred Temple Sutra',
    kanji: '古写経',
    tagline: 'Heavily smoked, tea-foxed & ember-singed monastery scroll',
    paperBase: '#d6be93',
    paperEdge: '#9f8052',
    paperTint: 'rgba(148, 108, 56, 0.24)',
    paperGutter: 'rgba(34, 20, 8, 0.44)',
    paperRule: 'rgba(60, 40, 20, 0.2)',
    inkPrimary: '#1c120b',
    inkMuted: '#513922',
    inkMist: '#7b6042',
    vermilion: '#942519',
    emberGold: '#8c5e1c',
    boardBg: '#463322',
    boardRim: '#9b7b4b',
    pageStack: '#b4976b',
    shadowColor: 'rgba(16, 10, 5, 0.48)',
    isDark: false,
  },
  midnight_obsidian: {
    id: 'midnight_obsidian',
    name: 'Andon Oil-Lamp',
    kanji: '行灯',
    tagline: 'Deep amber lantern-smoked parchment for late-night ink',
    paperBase: '#caa877',
    paperEdge: '#8e6b3e',
    paperTint: 'rgba(128, 86, 36, 0.28)',
    paperGutter: 'rgba(28, 16, 6, 0.48)',
    paperRule: 'rgba(52, 34, 16, 0.22)',
    inkPrimary: '#19100a',
    inkMuted: '#4a321d',
    inkMist: '#705236',
    vermilion: '#8f2217',
    emberGold: '#a06a1a',
    boardBg: '#2a1d13',
    boardRim: '#9a7640',
    pageStack: '#a68454',
    shadowColor: 'rgba(12, 7, 3, 0.54)',
    isDark: false,
  },
  indigo_silk: {
    id: 'indigo_silk',
    name: 'Weathered Xuan Ash',
    kanji: '灰宣紙',
    tagline: 'Ash-dusted antique Chinese Xuan paper & iron-soot ink',
    paperBase: '#dcd8c8',
    paperEdge: '#b0aa94',
    paperTint: 'rgba(156, 158, 146, 0.22)',
    paperGutter: 'rgba(26, 32, 38, 0.36)',
    paperRule: 'rgba(42, 50, 58, 0.18)',
    inkPrimary: '#161a1e',
    inkMuted: '#3f4952',
    inkMist: '#6b757e',
    vermilion: '#992a21',
    emberGold: '#8c6f2f',
    boardBg: '#202d34',
    boardRim: '#96a0a6',
    pageStack: '#bdb9a6',
    shadowColor: 'rgba(14, 18, 22, 0.44)',
    isDark: false,
  },
};

export const COVER_FABRICS: Record<CoverFabric, FabricStyle> = {
  indigo_cloth: {
    id: 'indigo_cloth',
    name: 'Charred Aizome',
    base: '#24373c',
    accent: '#172529',
    stitch: '#dfd2b4',
    border: 'rgba(223, 210, 180, 0.28)',
    textureUrl: '/assets/materials/charred_aizome_cover.jpg',
    tintOverlay: 'rgba(18, 28, 32, 0.14)',
  },
  raw_hemp: {
    id: 'raw_hemp',
    name: 'Scorched Hemp',
    base: '#9b825d',
    accent: '#6f593b',
    stitch: '#ebe0c6',
    border: 'rgba(66, 48, 28, 0.35)',
    textureUrl: '/assets/materials/scorched_hemp_cover.jpg',
    tintOverlay: 'rgba(72, 52, 28, 0.12)',
    lightCover: true,
  },
  vermilion_brocade: {
    id: 'vermilion_brocade',
    name: 'Soot Vermilion',
    base: '#6c2b23',
    accent: '#481a14',
    stitch: '#e5d4b0',
    border: 'rgba(229, 212, 176, 0.28)',
    textureUrl: '/assets/materials/soot_vermilion_cover.jpg',
    tintOverlay: 'rgba(68, 22, 16, 0.16)',
  },
  moss_linen: {
    id: 'moss_linen',
    name: 'Charred Moss',
    base: '#3c4839',
    accent: '#262f24',
    stitch: '#e2d6b8',
    border: 'rgba(226, 214, 184, 0.28)',
    textureUrl: '/assets/materials/charred_moss_cover.jpg',
    tintOverlay: 'rgba(32, 40, 30, 0.16)',
  },
  charcoal_silk: {
    id: 'charcoal_silk',
    name: 'Burnt Pine Soot',
    base: '#29221d',
    accent: '#181310',
    stitch: '#d8c5a0',
    border: 'rgba(216, 197, 160, 0.26)',
    textureUrl: '/assets/materials/charred_aizome_cover.jpg',
    tintOverlay: 'rgba(28, 20, 14, 0.56)',
  },
};

export interface SceneMetadata {
  id: SumiSceneKind;
  name: string;
  kanji: string;
  plateUrl: string;
  motionKind: 'wave' | 'mist' | 'dragon' | 'snow' | 'garden' | 'incense';
}

export const SCENE_CATALOG: Record<SumiSceneKind, SceneMetadata> = {
  mist_mountains: {
    id: 'mist_mountains',
    name: 'Crane & Gnarled Pine',
    kanji: '松鶴',
    plateUrl: '/assets/scenes/crane_pine.jpg',
    motionKind: 'mist',
  },
  temple_lantern: {
    id: 'temple_lantern',
    name: 'Plum Blossoms in Snow',
    kanji: '雪中梅',
    plateUrl: '/assets/scenes/plum_snow.jpg',
    motionKind: 'snow',
  },
  bamboo_rain: {
    id: 'bamboo_rain',
    name: 'Great Wave & Fuji',
    kanji: '富嶽浪裏',
    plateUrl: '/assets/scenes/great_wave.jpg',
    motionKind: 'wave',
  },
  koi_ripples: {
    id: 'koi_ripples',
    name: 'Karesansui Zen Garden',
    kanji: '枯山水',
    plateUrl: '/assets/scenes/zen_garden.jpg',
    motionKind: 'garden',
  },
  incense_smoke: {
    id: 'incense_smoke',
    name: 'Ensō & Temple Incense',
    kanji: '円相香煙',
    plateUrl: '/assets/scenes/enso_incense.jpg',
    motionKind: 'incense',
  },
  storm_ink: {
    id: 'storm_ink',
    name: 'Song Cloud Dragon',
    kanji: '雲龍図',
    plateUrl: '/assets/scenes/cloud_dragon.jpg',
    motionKind: 'dragon',
  },
};

export const SCENE_LABELS: Record<SumiSceneKind, { name: string; kanji: string }> = {
  mist_mountains: { name: SCENE_CATALOG.mist_mountains.name, kanji: SCENE_CATALOG.mist_mountains.kanji },
  temple_lantern: { name: SCENE_CATALOG.temple_lantern.name, kanji: SCENE_CATALOG.temple_lantern.kanji },
  bamboo_rain: { name: SCENE_CATALOG.bamboo_rain.name, kanji: SCENE_CATALOG.bamboo_rain.kanji },
  koi_ripples: { name: SCENE_CATALOG.koi_ripples.name, kanji: SCENE_CATALOG.koi_ripples.kanji },
  incense_smoke: { name: SCENE_CATALOG.incense_smoke.name, kanji: SCENE_CATALOG.incense_smoke.kanji },
  storm_ink: { name: SCENE_CATALOG.storm_ink.name, kanji: SCENE_CATALOG.storm_ink.kanji },
};

export function resolveInkLayerColor(layer: InkLayer, palette: ThemePalette): string {
  switch (layer) {
    case 'paper':
      return 'transparent';
    case 'mist_wash':
      return palette.inkMist;
    case 'medium_ink':
      return palette.inkMuted;
    case 'deep_sumi':
      return palette.inkPrimary;
    case 'vermilion_accent':
      return palette.vermilion;
    case 'ember_gold':
      return palette.emberGold;
  }
}

export function themeCssVars(palette: ThemePalette): string {
  return [
    `--paper-base: ${palette.paperBase}`,
    `--paper-edge: ${palette.paperEdge}`,
    `--paper-tint: ${palette.paperTint}`,
    `--paper-gutter: ${palette.paperGutter}`,
    `--paper-rule: ${palette.paperRule}`,
    `--ink-primary: ${palette.inkPrimary}`,
    `--ink-muted: ${palette.inkMuted}`,
    `--ink-mist: ${palette.inkMist}`,
    `--vermilion: ${palette.vermilion}`,
    `--ember-gold: ${palette.emberGold}`,
    `--board-bg: ${palette.boardBg}`,
    `--board-rim: ${palette.boardRim}`,
    `--page-stack: ${palette.pageStack}`,
    `--shadow-color: ${palette.shadowColor}`,
  ].join('; ');
}
