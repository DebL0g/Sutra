import { describe, expect, it } from 'vitest';
import {
  BOOK_THEMES,
  COVER_FABRICS,
  SCENE_CATALOG,
  resolveInkLayerColor,
  themeCssVars,
} from './themes';

describe('SUTRA 3D soft Washi & traveler parchment palettes, woven cloth covers, and Sumi-e catalog', () => {
  it('defines four soft daylight/candlelit paper palettes with zero harsh dark mode', () => {
    expect(Object.keys(BOOK_THEMES)).toHaveLength(4);
    expect(Object.keys(COVER_FABRICS)).toHaveLength(5);
    expect(Object.keys(SCENE_CATALOG)).toHaveLength(6);
    for (const theme of Object.values(BOOK_THEMES)) {
      expect(theme.isDark).toBe(false);
    }
    expect(BOOK_THEMES.washi_ink.name).toBe('Warm Kōzo Washi');
    expect(BOOK_THEMES.midnight_obsidian.name).toBe('Andon Oil-Lamp');
  });

  it('resolves semantic InkLayer colors cleanly', () => {
    expect(resolveInkLayerColor('paper', BOOK_THEMES.washi_ink)).toBe('transparent');
    expect(resolveInkLayerColor('vermilion_accent', BOOK_THEMES.washi_ink)).toBe(
      BOOK_THEMES.washi_ink.vermilion,
    );
    expect(resolveInkLayerColor('ember_gold', BOOK_THEMES.midnight_obsidian)).toBe(
      BOOK_THEMES.midnight_obsidian.emberGold,
    );
  });

  it('generates CSS custom properties string containing soft paper, ink, and page-stack tokens', () => {
    const vars = themeCssVars(BOOK_THEMES.washi_ink);
    expect(vars).toContain('--paper-base:');
    expect(vars).toContain('--ink-primary:');
    expect(vars).toContain('--vermilion:');
    expect(vars).toContain('--page-stack:');
  });
});
