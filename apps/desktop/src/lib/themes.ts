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
}

/**
 * Four authentic antique Edo Japanese & Song Dynasty daylight/candlelit paper palettes.
 * Zero generic developer dark mode — even night writing (Andon Evening) is warm candlelit amber washi.
 */
export const BOOK_THEMES: Record<BookTheme, ThemePalette> = {
  washi_ink: {
    id: 'washi_ink',
    name: 'Kōzo Morning',
    kanji: '楮紙',
    tagline: 'Sunlit 150-year mulberry washi & pine-soot sumi',
    paperBase: '#ebe0c9',
    paperEdge: '#d4be96',
    paperTint: 'rgba(235, 224, 201, 0.36)',
    paperGutter: 'rgba(58, 40, 22, 0.34)',
    paperRule: 'rgba(72, 54, 36, 0.16)',
    inkPrimary: '#1f1812',
    inkMuted: '#5b4b3b',
    inkMist: '#8b7964',
    vermilion: '#9e2b22',
    emberGold: '#a67428',
    boardBg: '#2b241e',
    boardRim: '#b79253',
    pageStack: '#d3be98',
    shadowColor: 'rgba(18, 11, 6, 0.56)',
    paperFilter: 'sepia(14%) brightness(1.01) contrast(1.02)',
    isDark: false,
  },
  bamboo_scroll: {
    id: 'bamboo_scroll',
    name: 'Smoked Temple Sutra',
    kanji: '古写経',
    tagline: 'Tea-washed & incense-aged antique parchment',
    paperBase: '#dfc89f',
    paperEdge: '#bfa172',
    paperTint: 'rgba(196, 160, 108, 0.34)',
    paperGutter: 'rgba(62, 38, 16, 0.38)',
    paperRule: 'rgba(84, 58, 28, 0.18)',
    inkPrimary: '#291c12',
    inkMuted: '#634a31',
    inkMist: '#8c7254',
    vermilion: '#9a2c1e',
    emberGold: '#9e6b20',
    boardBg: '#362719',
    boardRim: '#bc9450',
    pageStack: '#c4a97b',
    shadowColor: 'rgba(22, 13, 6, 0.58)',
    paperFilter: 'sepia(34%) brightness(0.95) contrast(1.04)',
    isDark: false,
  },
  midnight_obsidian: {
    id: 'midnight_obsidian',
    name: 'Andon Evening',
    kanji: '行灯',
    tagline: 'Warm candlelit honey-amber paper for late-night writing',
    paperBase: '#cfb285',
    paperEdge: '#a78655',
    paperTint: 'rgba(164, 118, 62, 0.36)',
    paperGutter: 'rgba(42, 24, 10, 0.44)',
    paperRule: 'rgba(66, 44, 22, 0.20)',
    inkPrimary: '#24180f',
    inkMuted: '#583f28',
    inkMist: '#7f6244',
    vermilion: '#99271d',
    emberGold: '#b8761c',
    boardBg: '#271b12',
    boardRim: '#b88d48',
    pageStack: '#b19161',
    shadowColor: 'rgba(12, 7, 3, 0.68)',
    paperFilter: 'sepia(46%) brightness(0.86) contrast(1.06)',
    isDark: false,
  },
  indigo_silk: {
    id: 'indigo_silk',
    name: 'Song Xuan Indigo',
    kanji: '宣紙藍',
    tagline: 'Pale antique Chinese Xuan paper & aizome slate ruling',
    paperBase: '#e3e0d2',
    paperEdge: '#c8c6b6',
    paperTint: 'rgba(216, 220, 212, 0.36)',
    paperGutter: 'rgba(28, 38, 52, 0.32)',
    paperRule: 'rgba(46, 62, 82, 0.16)',
    inkPrimary: '#1b2026',
    inkMuted: '#465466',
    inkMist: '#768496',
    vermilion: '#a12f27',
    emberGold: '#9c7c34',
    boardBg: '#1c2838',
    boardRim: '#aebac8',
    pageStack: '#cbc9ba',
    shadowColor: 'rgba(14, 18, 26, 0.56)',
    paperFilter: 'saturate(72%) brightness(1.02) contrast(1.01)',
    isDark: false,
  },
};

export const COVER_FABRICS: Record<CoverFabric, FabricStyle> = {
  indigo_cloth: {
    id: 'indigo_cloth',
    name: 'Aizome Indigo',
    base: '#22364d',
    accent: '#152333',
    stitch: '#e4d5b3',
    border: 'rgba(228, 213, 179, 0.34)',
    textureUrl: '/assets/materials/aizome_cloth.jpg',
    tintOverlay: 'rgba(20, 34, 52, 0.24)',
  },
  raw_hemp: {
    id: 'raw_hemp',
    name: 'Kakishibu Hemp',
    base: '#876342',
    accent: '#5f4329',
    stitch: '#f0e2c4',
    border: 'rgba(240, 226, 196, 0.34)',
    textureUrl: '/assets/materials/hemp_cover.jpg',
    tintOverlay: 'rgba(84, 54, 28, 0.18)',
  },
  vermilion_brocade: {
    id: 'vermilion_brocade',
    name: 'Lacquer Cinnabar',
    base: '#752922',
    accent: '#4d1814',
    stitch: '#e8cfa0',
    border: 'rgba(232, 207, 160, 0.36)',
    textureUrl: '/assets/materials/hemp_cover.jpg',
    tintOverlay: 'rgba(115, 28, 22, 0.62)',
  },
  moss_linen: {
    id: 'moss_linen',
    name: 'Temple Moss Linen',
    base: '#394635',
    accent: '#242e21',
    stitch: '#e6d8b5',
    border: 'rgba(230, 216, 181, 0.32)',
    textureUrl: '/assets/materials/hemp_cover.jpg',
    tintOverlay: 'rgba(34, 52, 34, 0.56)',
  },
  charcoal_silk: {
    id: 'charcoal_silk',
    name: 'Sumi Smoked Cloth',
    base: '#2f2924',
    accent: '#1d1916',
    stitch: '#d9be88',
    border: 'rgba(217, 190, 136, 0.32)',
    textureUrl: '/assets/materials/aizome_cloth.jpg',
    tintOverlay: 'rgba(30, 24, 20, 0.62)',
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
