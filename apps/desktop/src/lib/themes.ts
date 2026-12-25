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
  spineTint: string;
  tintOverlay: string;
  lightCover?: boolean;
}

/**
 * Four soft, tactile, gently aged paper palettes blending handmade Kōzo Washi
 * with warm antique traveler's parchment (zero harsh dark-wood slabs).
 */
export const BOOK_THEMES: Record<BookTheme, ThemePalette> = {
  washi_ink: {
    id: 'washi_ink',
    name: 'Warm Kōzo Washi',
    kanji: '楮紙',
    tagline: 'Soft cotton-mulberry Washi & deep pine-soot ink',
    paperBase: '#f1e8d6',
    paperEdge: '#dfd0b5',
    paperTint: 'rgba(220, 200, 166, 0.08)',
    paperGutter: 'rgba(48, 34, 22, 0.24)',
    paperRule: 'rgba(66, 50, 34, 0.13)',
    inkPrimary: '#211913',
    inkMuted: '#5b4836',
    inkMist: '#8a7660',
    vermilion: '#a63326',
    emberGold: '#a47934',
    boardBg: '#273a48',
    boardRim: '#bfa06e',
    pageStack: '#e4d8c0',
    shadowColor: 'rgba(24, 16, 10, 0.34)',
    isDark: false,
  },
  bamboo_scroll: {
    id: 'bamboo_scroll',
    name: 'Tea-Steeped Parchment',
    kanji: '茶染紙',
    tagline: 'Gently aged apothecary parchment with warm foxing',
    paperBase: '#e8d8bc',
    paperEdge: '#d1ba92',
    paperTint: 'rgba(176, 138, 86, 0.14)',
    paperGutter: 'rgba(46, 30, 16, 0.28)',
    paperRule: 'rgba(72, 52, 32, 0.15)',
    inkPrimary: '#231810',
    inkMuted: '#5d442d',
    inkMist: '#8a6f52',
    vermilion: '#9f2e22',
    emberGold: '#996d29',
    boardBg: '#513c2b',
    boardRim: '#b8945c',
    pageStack: '#d7c39f',
    shadowColor: 'rgba(22, 14, 8, 0.38)',
    isDark: false,
  },
  midnight_obsidian: {
    id: 'midnight_obsidian',
    name: 'Andon Oil-Lamp',
    kanji: '行灯',
    tagline: 'Candlelit amber-warmed paper for quiet evening ink',
    paperBase: '#dec7a0',
    paperEdge: '#c2a475',
    paperTint: 'rgba(154, 112, 58, 0.18)',
    paperGutter: 'rgba(38, 24, 12, 0.34)',
    paperRule: 'rgba(62, 42, 24, 0.16)',
    inkPrimary: '#1e140d',
    inkMuted: '#533b25',
    inkMist: '#7e6144',
    vermilion: '#97291e',
    emberGold: '#a87526',
    boardBg: '#32261e',
    boardRim: '#b68f52',
    pageStack: '#ccb289',
    shadowColor: 'rgba(18, 11, 5, 0.44)',
    isDark: false,
  },
  indigo_silk: {
    id: 'indigo_silk',
    name: 'Silver Mist Xuan',
    kanji: '霧宣紙',
    tagline: 'Soft cool ash-white Xuan paper & iron-gall ink',
    paperBase: '#eceae0',
    paperEdge: '#d7d3c5',
    paperTint: 'rgba(154, 162, 164, 0.1)',
    paperGutter: 'rgba(34, 40, 48, 0.22)',
    paperRule: 'rgba(48, 56, 66, 0.13)',
    inkPrimary: '#1a1f25',
    inkMuted: '#485460',
    inkMist: '#77838e',
    vermilion: '#a13128',
    emberGold: '#967c3e',
    boardBg: '#273a48',
    boardRim: '#aab2b6',
    pageStack: '#dedbd0',
    shadowColor: 'rgba(18, 22, 28, 0.34)',
    isDark: false,
  },
};

export const COVER_FABRICS: Record<CoverFabric, FabricStyle> = {
  indigo_cloth: {
    id: 'indigo_cloth',
    name: 'Faded Aizome Linen',
    base: '#273a48',
    accent: '#1b2934',
    stitch: '#e6dbc2',
    border: 'rgba(230, 219, 194, 0.28)',
    textureUrl: '/assets/materials/soft_indigo_cloth.jpg',
    spineTint: '#483224',
    tintOverlay: 'rgba(20, 32, 42, 0.08)',
  },
  raw_hemp: {
    id: 'raw_hemp',
    name: 'Woven Raw Hemp',
    base: '#9e8a6c',
    accent: '#78664c',
    stitch: '#f1e7d2',
    border: 'rgba(72, 56, 36, 0.28)',
    textureUrl: '/assets/materials/soft_hemp_cloth.jpg',
    spineTint: '#593e2b',
    tintOverlay: 'rgba(84, 66, 42, 0.06)',
    lightCover: true,
  },
  vermilion_brocade: {
    id: 'vermilion_brocade',
    name: 'Madder Clay Cloth',
    base: '#76342a',
    accent: '#54221a',
    stitch: '#ecdcc0',
    border: 'rgba(236, 220, 192, 0.26)',
    textureUrl: '/assets/materials/soft_vermilion_cloth.jpg',
    spineTint: '#46261d',
    tintOverlay: 'rgba(78, 28, 20, 0.08)',
  },
  moss_linen: {
    id: 'moss_linen',
    name: 'Kyoto Moss Linen',
    base: '#42503e',
    accent: '#2e392b',
    stitch: '#e8dec5',
    border: 'rgba(232, 222, 197, 0.26)',
    textureUrl: '/assets/materials/soft_moss_cloth.jpg',
    spineTint: '#463324',
    tintOverlay: 'rgba(34, 44, 32, 0.08)',
  },
  charcoal_silk: {
    id: 'charcoal_silk',
    name: 'Soft Pine Charcoal',
    base: '#342e2a',
    accent: '#231e1b',
    stitch: '#e3d5b8',
    border: 'rgba(227, 213, 184, 0.24)',
    textureUrl: '/assets/materials/soft_charcoal_cloth.jpg',
    spineTint: '#3b291e',
    tintOverlay: 'rgba(24, 19, 16, 0.1)',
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
    name: 'Kiso Mountains in Snow',
    kanji: '木曽雪',
    plateUrl: '/assets/edo-ascii/snowy_gorge-banner.png',
    motionKind: 'snow',
  },
  temple_lantern: {
    id: 'temple_lantern',
    name: 'Window Cat at Asakusa',
    kanji: '窓猫',
    plateUrl: '/assets/edo-ascii/asakusa_cat-banner.png',
    motionKind: 'mist',
  },
  bamboo_rain: {
    id: 'bamboo_rain',
    name: 'The Great Wave',
    kanji: '富嶽浪裏',
    plateUrl: '/assets/edo-ascii/great_wave-banner.png',
    motionKind: 'wave',
  },
  koi_ripples: {
    id: 'koi_ripples',
    name: 'Cherry & Bullfinches',
    kanji: '桜鳥',
    plateUrl: '/assets/edo-ascii/cherry_bullfinch-banner.png',
    motionKind: 'incense',
  },
  incense_smoke: {
    id: 'incense_smoke',
    name: 'Warm Tea in Rain',
    kanji: '雨茶',
    plateUrl: '/assets/edo-ascii/tea_spirit-banner.png',
    motionKind: 'incense',
  },
  storm_ink: {
    id: 'storm_ink',
    name: 'Storm Below Fuji',
    kanji: '白雨',
    plateUrl: '/assets/edo-ascii/storm_fuji-banner.png',
    motionKind: 'snow',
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
