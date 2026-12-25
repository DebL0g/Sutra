export type InkFontId = 'edo_pen' | 'sumi_brush' | 'woodblock' | 'pixel_edo';

export interface InkFontPreset {
  id: InkFontId;
  name: string;
  kanji: string;
  sample: string;
  brushStack: string;
  proseStack: string;
}

export const INK_FONTS: Record<InkFontId, InkFontPreset> = {
  edo_pen: {
    id: 'edo_pen',
    name: 'Edo Ink Pen',
    kanji: '筆',
    sample: 'Klee One + Yuji Boku',
    brushStack: "'Yuji Boku', 'Yuji Syuku', serif",
    proseStack: "'Klee One', 'Kaisei Decol', 'Kaisei Tokumin', serif",
  },
  sumi_brush: {
    id: 'sumi_brush',
    name: 'Sumi Brush',
    kanji: '墨',
    sample: 'Yuji Boku Calligraphy',
    brushStack: "'Yuji Boku', 'Yuji Syuku', serif",
    proseStack: "'Yuji Boku', 'Yuji Syuku', serif",
  },
  woodblock: {
    id: 'woodblock',
    name: 'Woodblock Print',
    kanji: '版',
    sample: 'Kaisei Decol Serif',
    brushStack: "'Kaisei Decol', 'Yuji Boku', serif",
    proseStack: "'Kaisei Decol', 'Kaisei Tokumin', serif",
  },
  pixel_edo: {
    id: 'pixel_edo',
    name: 'Eastward Pixel',
    kanji: '点',
    sample: 'DotGothic16 Hi-Bit',
    brushStack: "'DotGothic16', 'Yuji Boku', monospace",
    proseStack: "'DotGothic16', 'Klee One', monospace",
  },
};

export const INK_FONT_LIST: InkFontPreset[] = Object.values(INK_FONTS);

const STORAGE_KEY = 'sutra_v3_ink_font';

export function getSavedInkFont(): InkFontId {
  if (typeof window === 'undefined') return 'edo_pen';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) as InkFontId | null;
    if (raw && INK_FONTS[raw]) return raw;
  } catch {
    // ignore storage errors
  }
  return 'edo_pen';
}

export function applyInkFont(id: InkFontId): void {
  const preset = INK_FONTS[id] ?? INK_FONTS.edo_pen;
  if (typeof document !== 'undefined') {
    document.documentElement.style.setProperty('--font-brush', preset.brushStack);
    document.documentElement.style.setProperty('--font-serif', preset.proseStack);
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, preset.id);
    } catch {
      // ignore storage errors
    }
  }
}
