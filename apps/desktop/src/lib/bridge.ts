import { invoke } from '@tauri-apps/api/core';

export type BookTheme =
  | 'washi_ink'
  | 'midnight_obsidian'
  | 'indigo_silk'
  | 'bamboo_scroll';

export interface CoreStatus {
  app_name: string;
  core_version: string;
  protocol_version: number;
  default_theme: BookTheme;
  available_themes: BookTheme[];
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__);
}

export const FALLBACK_STATUS: CoreStatus = {
  app_name: 'SUTRA',
  core_version: '0.1.0-web-preview',
  protocol_version: 1,
  default_theme: 'washi_ink',
  available_themes: [
    'washi_ink',
    'midnight_obsidian',
    'indigo_silk',
    'bamboo_scroll',
  ],
};

export async function fetchCoreStatus(): Promise<CoreStatus> {
  if (!isTauriRuntime()) {
    return FALLBACK_STATUS;
  }
  return invoke<CoreStatus>('get_core_status');
}
