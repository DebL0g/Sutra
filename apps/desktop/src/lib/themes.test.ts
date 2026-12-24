import { describe, expect, it } from 'vitest';
import {
  BOOK_THEMES,
  COVER_FABRICS,
  resolveInkLayerColor,
  themeCssVars,
} from './themes';

describe('Edo book themes & silk fabrics', () => {
  it('defines all four paper themes and five cover fabrics', () => {
    expect(Object.keys(BOOK_THEMES)).toHaveLength(4);
    expect(Object.keys(COVER_FABRICS)).toHaveLength(5);
    expect(BOOK_THEMES.washi_ink.isDark).toBe(false);
    expect(BOOK_THEMES.midnight_obsidian.isDark).toBe(true);
  });

  it('resolves semantic InkLayer colors cleanly for light and dark themes', () => {
    expect(resolveInkLayerColor('paper', BOOK_THEMES.washi_ink)).toBe('transparent');
    expect(resolveInkLayerColor('vermilion_accent', BOOK_THEMES.washi_ink)).toBe(
      BOOK_THEMES.washi_ink.vermilion,
    );
    expect(resolveInkLayerColor('ember_gold', BOOK_THEMES.midnight_obsidian)).toBe(
      BOOK_THEMES.midnight_obsidian.emberGold,
    );
  });

  it('generates CSS custom properties string containing paper and ink tokens', () => {
    const vars = themeCssVars(BOOK_THEMES.washi_ink);
    expect(vars).toContain('--paper-base:');
    expect(vars).toContain('--ink-primary:');
    expect(vars).toContain('--vermilion:');
  });
});
