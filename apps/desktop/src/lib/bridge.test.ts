import { describe, expect, it } from 'vitest';
import { FALLBACK_STATUS, fetchCoreStatus, isTauriRuntime } from './bridge';

describe('sutra desktop bridge', () => {
  it('detects non-tauri browser/test environment cleanly', () => {
    expect(isTauriRuntime()).toBe(false);
  });

  it('returns fallback core status outside Tauri runtime', async () => {
    const status = await fetchCoreStatus();
    expect(status).toEqual(FALLBACK_STATUS);
    expect(status.app_name).toBe('SUTRA');
    expect(status.default_theme).toBe('washi_ink');
    expect(status.available_themes).toContain('midnight_obsidian');
  });
});
