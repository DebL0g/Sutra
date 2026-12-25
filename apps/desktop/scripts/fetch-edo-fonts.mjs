import fs from 'node:fs';
import path from 'node:path';

const FONTS_DIR = path.resolve(import.meta.dirname, '..', 'public', 'fonts');
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';

// Clean any partial downloads first
for (const f of fs.readdirSync(FONTS_DIR)) {
  if (/^(YujiBoku|KleeOne|KaiseiDecol|DotGothic16|Silkscreen)-/.test(f)) {
    fs.unlinkSync(path.join(FONTS_DIR, f));
  }
}

// Download exact OFL custom Edo Brush, Japanese Ink Pen, Woodblock Carved Serif & Eastward Pixel fonts
const FAMILIES = [
  { name: 'YujiBoku', url: 'https://fonts.googleapis.com/css2?family=Yuji+Boku&display=swap', jpTail: 22 },
  { name: 'KleeOne', url: 'https://fonts.googleapis.com/css2?family=Klee+One:wght@400;600&display=swap', jpTail: 18 },
  { name: 'KaiseiDecol', url: 'https://fonts.googleapis.com/css2?family=Kaisei+Decol:wght@400;700&display=swap', jpTail: 18 },
  { name: 'DotGothic16', url: 'https://fonts.googleapis.com/css2?family=DotGothic16&display=swap', jpTail: 18 },
  { name: 'Silkscreen', url: 'https://fonts.googleapis.com/css2?family=Silkscreen:wght@400;700&display=swap', jpTail: 10 },
];

async function main() {
  const cssParts = ['/* SUTRA Custom Offline Edo Ink, Brush Calligraphy & Eastward Pixel Fonts (OFL) */'];

  for (const fam of FAMILIES) {
    const res = await fetch(fam.url, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error(`Failed to fetch ${fam.name}: ${res.status}`);
    const rawCss = await res.text();
    const matches = [...rawCss.matchAll(/(\/\*[^*]*\*\/\s*)?@font-face\s*\{[^}]+\}/gs)];
    const total = matches.length;

    const selected = [];
    matches.forEach((m, idx) => {
      const block = m[0];
      const isLatin = /\/\*\s*(latin|latin-ext)\s*\*\//.test(block) || /U\+0000-00FF/.test(block);
      const isCommonJp = idx >= total - fam.jpTail;
      if (isLatin || isCommonJp) {
        selected.push({ idx, block, localBlock: '' });
      }
    });

    await Promise.all(
      selected.map(async (item) => {
        const urlM = item.block.match(/url\((https:\/\/[^)]+\.woff2)\)/);
        if (!urlM) return;
        const fontUrl = urlM[1];
        const fileName = `${fam.name}-${item.idx}.woff2`;
        const r = await fetch(fontUrl);
        if (!r.ok) throw new Error(`Failed font file ${fontUrl}: ${r.status}`);
        const buf = Buffer.from(await r.arrayBuffer());
        fs.writeFileSync(path.join(FONTS_DIR, fileName), buf);
        item.localBlock = item.block.replace(fontUrl, `/fonts/${fileName}`);
      }),
    );

    for (const item of selected) {
      if (item.localBlock) cssParts.push(item.localBlock);
    }
    console.log(`✓ ${fam.name}: ${selected.length} woff2 subsets (of ${total})`);
  }

  fs.writeFileSync(path.join(FONTS_DIR, 'edo-custom-fonts.css'), `${cssParts.join('\n\n')}\n`, 'utf8');
  console.log('✓ Wrote public/fonts/edo-custom-fonts.css');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
