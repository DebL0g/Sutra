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
  paperFilter: string;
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
 * Four authentic antique Edo Japanese & Song Dynasty handmade paper palettes.
 * Bright sunlit cream-ivory Fukurotoji washi, tea-smoked sutra parchment,
 * warm candlelit Andon honey paper, and pale Song Xuan slate-indigo paper.
 */
export const BOOK_THEMES: Record<BookTheme, ThemePalette> = {
  washi_ink: {
    id: 'washi_ink',
    name: 'Kōzo Morning',
    kanji: '楮紙',
    tagline: 'Sunlit cream-ivory mulberry washi & pine-soot sumi',
    paperBase: '#f5ede0',
    paperEdge: '#e3d5bc',
    paperTint: 'rgba(245, 237, 224, 0.14)',
    paperGutter: 'rgba(66, 52, 36, 0.22)',
    paperRule: 'rgba(54, 44, 34, 0.14)',
    inkPrimary: '#221c17',
    inkMuted: '#5e5042',
    inkMist: '#908272',
    vermilion: '#b53a2d',
    emberGold: '#b38336',
    boardBg: '#2e4951',
    boardRim: '#cbb487',
    pageStack: '#e4d8c3',
    shadowColor: 'rgba(28, 22, 16, 0.34)',
    paperFilter: 'none',
    isDark: false,
  },
  bamboo_scroll: {
    id: 'bamboo_scroll',
    name: 'Smoked Temple Sutra',
    kanji: '古写経',
    tagline: 'Tea-washed & incense-aged antique cream parchment',
    paperBase: '#ece0c7',
    paperEdge: '#d4be96',
    paperTint: 'rgba(202, 172, 122, 0.24)',
    paperGutter: 'rgba(72, 50, 26, 0.26)',
    paperRule: 'rgba(78, 56, 32, 0.16)',
    inkPrimary: '#2a1f16',
    inkMuted: '#654f38',
    inkMist: '#917a60',
    vermilion: '#a83426',
    emberGold: '#a67628',
    boardBg: '#5a4431',
    boardRim: '#ccb07c',
    pageStack: '#d8c5a2',
    shadowColor: 'rgba(30, 20, 10, 0.36)',
    paperFilter: 'none',
    isDark: false,
  },
  midnight_obsidian: {
    id: 'midnight_obsidian',
    name: 'Andon Evening',
    kanji: '行灯',
    tagline: 'Warm candlelit honey-amber paper for late-night writing',
    paperBase: '#e4cea8',
    paperEdge: '#c6a87a',
    paperTint: 'rgba(182, 134, 72, 0.28)',
    paperGutter: 'rgba(58, 36, 16, 0.30)',
    paperRule: 'rgba(72, 48, 24, 0.18)',
    inkPrimary: '#261b12',
    inkMuted: '#5d452e',
    inkMist: '#866b4c',
    vermilion: '#a53124',
    emberGold: '#bd8124',
    boardBg: '#37291e',
    boardRim: '#c59e58',
    pageStack: '#ccb187',
    shadowColor: 'rgba(24, 15, 7, 0.42)',
    paperFilter: 'none',
    isDark: false,
  },
  indigo_silk: {
    id: 'indigo_silk',
    name: 'Song Xuan Indigo',
    kanji: '宣紙藍',
    tagline: 'Pale antique Chinese Xuan paper & aizome slate ruling',
    paperBase: '#efeee6',
    paperEdge: '#d8d7cb',
    paperTint: 'rgba(222, 228, 224, 0.22)',
    paperGutter: 'rgba(36, 52, 66, 0.22)',
    paperRule: 'rgba(52, 72, 88, 0.15)',
    inkPrimary: '#1d242b',
    inkMuted: '#4c5c6b',
    inkMist: '#7e8e9d',
    vermilion: '#b0382e',
    emberGold: '#a3863d',
    boardBg: '#2b444e',
    boardRim: '#bdc8d0',
    pageStack: '#dbdad0',
    shadowColor: 'rgba(20, 28, 36, 0.34)',
    paperFilter: 'none',
    isDark: false,
  },
};

export const COVER_FABRICS: Record<CoverFabric, FabricStyle> = {
  indigo_cloth: {
    id: 'indigo_cloth',
    name: 'Mottled Aizome',
    base: '#2e4c54',
    accent: '#1f363d',
    stitch: '#efe7d6',
    border: 'rgba(239, 231, 214, 0.35)',
    textureUrl: '/assets/materials/cover_aizome_mottled.jpg',
    tintOverlay: 'rgba(24, 44, 52, 0.08)',
  },
  raw_hemp: {
    id: 'raw_hemp',
    name: 'Komon Ivory',
    base: '#dfd5c0',
    accent: '#c5b89e',
    stitch: '#f5efe2',
    border: 'rgba(92, 80, 62, 0.28)',
    textureUrl: '/assets/materials/cover_komon_cream.jpg',
    tintOverlay: 'rgba(235, 226, 206, 0.06)',
    lightCover: true,
  },
  vermilion_brocade: {
    id: 'vermilion_brocade',
    name: 'Seigaiha Coral',
    base: '#9c483d',
    accent: '#763128',
    stitch: '#f2e4cc',
    border: 'rgba(242, 228, 204, 0.34)',
    textureUrl: '/assets/materials/cover_sakura_vermilion.jpg',
    tintOverlay: 'rgba(130, 48, 38, 0.08)',
  },
  moss_linen: {
    id: 'moss_linen',
    name: 'Matsuba Sage',
    base: '#586a56',
    accent: '#3e4d3d',
    stitch: '#f0e9d8',
    border: 'rgba(240, 233, 216, 0.34)',
    textureUrl: '/assets/materials/cover_moss_hemp.jpg',
    tintOverlay: 'rgba(54, 72, 54, 0.08)',
  },
  charcoal_silk: {
    id: 'charcoal_silk',
    name: 'Smoked Sumi',
    base: '#3b3733',
    accent: '#262320',
    stitch: '#e8dcc3',
    border: 'rgba(232, 220, 195, 0.3)',
    textureUrl: '/assets/materials/cover_aizome_mottled.jpg',
    tintOverlay: 'rgba(42, 36, 30, 0.42)',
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
    `--paper-filter: ${palette.paperFilter}`,
  ].join('; ');
}
