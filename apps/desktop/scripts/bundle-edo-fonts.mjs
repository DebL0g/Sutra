/**
 * Downloads offline WOFF2 subsets for Yuji Syuku (rough Edo dry-brush calligraphy)
 * and Kaisei Tokumin (classic Edo woodblock serif) for all Latin + SUTRA kanji characters.
 */
import fs from 'node:fs';
import path from 'node:path';

const FONT_DIR = path.resolve(import.meta.dirname, '..', 'public', 'fonts');
const RAW_CSS = fs.readFileSync(path.join(FONT_DIR, 'google_raw.css'), 'utf8');

// Characters actually used in SUTRA UI (Latin + Kanji/Hiragana/Devanagari symbols)
const SUTRA_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,;:!?\'"-–—·/()[]{}#%&+×←→↑↓−□✥♪●■' +
  '経書架頁目探墨朱貼印火昼心身封時葉静望喜謝愁休明恋驚悲不安躁怒花風月雨夢灯栞冊灰' +
  '楮紙古写経行灯宣紙藍松鶴雪中梅富嶽浪裏枯山水円相香煙雲龍図漢漢字第一二三四五六七八九十〇肉सूत्र';

const NEEDED_CP = new Set(Array.from(SUTRA_CHARS).map((c) => c.codePointAt(0)));

function parseRanges(rangeStr) {
  const ranges = [];
  for (const part of rangeStr.split(',')) {
    const clean = part.trim().replace(/^U\+/i, '');
    if (clean.includes('-')) {
      const [a, b] = clean.split('-').map((h) => Number.parseInt(h, 16));
      ranges.push([a, b]);
    } else if (clean) {
      const v = Number.parseInt(clean, 16);
      ranges.push([v, v]);
    }
  }
  return ranges;
}

function blockMatches(rangeStr) {
  if (!rangeStr) return true;
  const ranges = parseRanges(rangeStr);
  for (const cp of NEEDED_CP) {
    for (const [a, b] of ranges) {
      if (cp >= a && cp <= b) return true;
    }
  }
  return false;
}

async function main() {
  const blocks = RAW_CSS.match(/@font-face\s*\{[^}]+\}/g) ?? [];
  const kept = [];
  let idx = 0;

  for (const block of blocks) {
    const urMatch = block.match(/unicode-range:\s*([^;]+);/);
    const urlMatch = block.match(/url\((https:\/\/[^)]+\.woff2)\)/);
    if (!urlMatch) continue;
    if (urMatch && !blockMatches(urMatch[1])) continue;

    const url = urlMatch[1];
    const famMatch = block.match(/font-family:\s*'([^']+)'/);
    const wtMatch = block.match(/font-weight:\s*(\d+)/);
    const slug = `${(famMatch?.[1] ?? 'edo').replace(/\s+/g, '')}-${wtMatch?.[1] ?? '400'}-${idx++}.woff2`;
    const dest = path.join(FONT_DIR, slug);

    const res = await fetch(url);
    if (!res.ok) continue;
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(dest, buf);
    kept.push(block.replace(url, slug));
  }

  fs.writeFileSync(
    path.join(FONT_DIR, 'edo-fonts.css'),
    `/* Offline SIL-OFL Rough Edo Brush & Woodblock Fonts (Yuji Syuku + Kaisei Tokumin) */\n${kept.join('\n')}\n`,
  );
  fs.unlinkSync(path.join(FONT_DIR, 'google_raw.css'));
  console.log(`✓ Bundled ${kept.length} offline Edo font subsets into public/fonts/edo-fonts.css`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
