import type { BookTheme, CoverFabric, InkLayer, SumiSceneKind } from './bridge';

export interface ThemePalette {
  id: BookTheme;
  name: string;
  kanji: string;
  tagline: string;
  paperBase: string;
  paperEdge: string;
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
}

export const BOOK_THEMES: Record<BookTheme, ThemePalette> = {
  washi_ink: {
    id: 'washi_ink',
    name: 'Washi Ink',
    kanji: '和紙',
    tagline: 'Handmade rice paper & charcoal sumi',
    paperBase: '#f5ede0',
    paperEdge: '#e6d7bf',
    paperGutter: 'rgba(68, 50, 32, 0.22)',
    paperRule: 'rgba(92, 74, 54, 0.14)',
    inkPrimary: '#1d1814',
    inkMuted: '#66584a',
    inkMist: '#9b8d7d',
    vermilion: '#b5322a',
    emberGold: '#c78c2e',
    boardBg: '#27221e',
    boardRim: '#c59d58',
    pageStack: '#dfd0b8',
    shadowColor: 'rgba(18, 12, 8, 0.48)',
    isDark: false,
  },
  midnight_obsidian: {
    id: 'midnight_obsidian',
    name: 'Midnight Obsidian',
    kanji: '墨夜',
    tagline: 'Charcoal pages & warm lantern glow',
    paperBase: '#181614',
    paperEdge: '#100f0d',
    paperGutter: 'rgba(0, 0, 0, 0.65)',
    paperRule: 'rgba(218, 198, 168, 0.09)',
    inkPrimary: '#ede3d2',
    inkMuted: '#9e9281',
    inkMist: '#6c6358',
    vermilion: '#e05045',
    emberGold: '#f0b85c',
    boardBg: '#0d0c0b',
    boardRim: '#9b7b44',
    pageStack: '#25211d',
    shadowColor: 'rgba(0, 0, 0, 0.72)',
    isDark: true,
  },
  indigo_silk: {
    id: 'indigo_silk',
    name: 'Indigo Silk',
    kanji: '藍染',
    tagline: 'Moonlit paper & aizome slate ink',
    paperBase: '#eaedf3',
    paperEdge: '#d6dde8',
    paperGutter: 'rgba(22, 34, 58, 0.22)',
    paperRule: 'rgba(38, 56, 88, 0.12)',
    inkPrimary: '#172133',
    inkMuted: '#4e5f7a',
    inkMist: '#8696ae',
    vermilion: '#ba362f',
    emberGold: '#c29944',
    boardBg: '#1b263b',
    boardRim: '#b7c4d8',
    pageStack: '#ced6e3',
    shadowColor: 'rgba(12, 18, 30, 0.5)',
    isDark: false,
  },
  bamboo_scroll: {
    id: 'bamboo_scroll',
    name: 'Bamboo Scroll',
    kanji: '竹簡',
    tagline: 'Aged parchment & warm sepia brush',
    paperBase: '#efe4c6',
    paperEdge: '#decba0',
    paperGutter: 'rgba(72, 50, 22, 0.24)',
    paperRule: 'rgba(92, 68, 36, 0.14)',
    inkPrimary: '#2b2016',
    inkMuted: '#6c563f',
    inkMist: '#9b8668',
    vermilion: '#ae3425',
    emberGold: '#b8832c',
    boardBg: '#36291c',
    boardRim: '#c59e58',
    pageStack: '#d6c192',
    shadowColor: 'rgba(24, 16, 8, 0.5)',
    isDark: false,
  },
};

export const COVER_FABRICS: Record<CoverFabric, FabricStyle> = {
  charcoal_silk: {
    id: 'charcoal_silk',
    name: 'Charcoal Silk',
    base: '#25211e',
    accent: '#181513',
    stitch: '#c9a35d',
    border: 'rgba(201, 163, 93, 0.34)',
  },
  indigo_cloth: {
    id: 'indigo_cloth',
    name: 'Aizome Indigo',
    base: '#1d2a42',
    accent: '#121b2d',
    stitch: '#e0cfa9',
    border: 'rgba(224, 207, 169, 0.32)',
  },
  vermilion_brocade: {
    id: 'vermilion_brocade',
    name: 'Vermilion Brocade',
    base: '#6f241f',
    accent: '#4e1714',
    stitch: '#e2bd72',
    border: 'rgba(226, 189, 114, 0.38)',
  },
  moss_linen: {
    id: 'moss_linen',
    name: 'Temple Moss',
    base: '#2b3a2e',
    accent: '#1c271e',
    stitch: '#d9c698',
    border: 'rgba(217, 198, 152, 0.32)',
  },
  raw_hemp: {
    id: 'raw_hemp',
    name: 'Raw Hemp',
    base: '#9c8b70',
    accent: '#7a6b54',
    stitch: '#2a221c',
    border: 'rgba(42, 34, 28, 0.32)',
  },
};

export const SCENE_LABELS: Record<SumiSceneKind, { name: string; kanji: string }> = {
  mist_mountains: { name: 'Mist Mountains', kanji: '山水' },
  bamboo_rain: { name: 'Bamboo Rain', kanji: '竹雨' },
  temple_lantern: { name: 'Temple Lantern', kanji: '灯籠' },
  koi_ripples: { name: 'Koi Ripples', kanji: '鯉波' },
  incense_smoke: { name: 'Incense Smoke', kanji: '香煙' },
  storm_ink: { name: 'Ink Storm', kanji: '墨嵐' },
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
