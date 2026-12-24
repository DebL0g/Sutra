import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const DESKTOP_DIR = path.resolve(import.meta.dirname, '..');
const outArgIdx = process.argv.indexOf('--outDir');
const OUT_DIR =
  outArgIdx >= 0 && process.argv[outArgIdx + 1]
    ? path.resolve(process.argv[outArgIdx + 1])
    : path.join(DESKTOP_DIR, '.e2e-screenshots');

const CHROME_CANDIDATES = [
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];

function findBrowser() {
  for (const candidate of CHROME_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error('No Chromium-based browser found for headless E2E verification.');
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // keep polling until ready
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for preview server at ${url}`);
}

async function assertWebGlAsciiRendered(page, selector) {
  const stats = await page.evaluate((sel) => {
    const canvas = document.querySelector(sel);
    if (!canvas || !(canvas instanceof HTMLCanvasElement)) {
      return { ok: false, reason: 'canvas not found' };
    }
    const gl = canvas.getContext('webgl2');
    if (!gl) {
      return { ok: false, reason: 'webgl2 context missing' };
    }
    const w = canvas.width;
    const h = canvas.height;
    const pixels = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

    // Measure color variance across pixels so we verify real high-render ASCII strokes drew
    let minLuma = 255;
    let maxLuma = 0;
    let distinctBuckets = new Set();
    for (let i = 0; i < pixels.length; i += 16) {
      const luma = Math.round(0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]);
      if (luma < minLuma) minLuma = luma;
      if (luma > maxLuma) maxLuma = luma;
      distinctBuckets.add(Math.floor(luma / 16));
    }
    return {
      ok: maxLuma - minLuma > 35 && distinctBuckets.size >= 4,
      width: w,
      height: h,
      contrastSpan: maxLuma - minLuma,
      buckets: distinctBuckets.size,
    };
  }, selector);

  if (!stats.ok) {
    throw new Error(`WebGL2 ASCII canvas check failed for ${selector}: ${JSON.stringify(stats)}`);
  }
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const port = 4179;
  const url = `http://127.0.0.1:${port}/`;

  const viteBin = path.join(DESKTOP_DIR, 'node_modules', 'vite', 'bin', 'vite.js');
  const previewProc = spawn(
    process.execPath,
    [viteBin, 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: DESKTOP_DIR, stdio: 'pipe' },
  );

  let browser;
  const errors = [];

  try {
    await waitForServer(url);
    browser = await chromium.launch({
      executablePath: findBrowser(),
      headless: true,
      args: ['--enable-webgl', '--use-gl=angle', '--enable-unsafe-swiftshader'],
    });

    const context = await browser.newContext({
      viewport: { width: 580, height: 740 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();

    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });

    await page.goto(url, { waitUntil: 'networkidle' });

    // Subtle dark cedar/tatami backdrop so the floating transparent Edo book silhouette reads cleanly.
    await page.addStyleTag({
      content: `html, body { background: radial-gradient(circle at 50% 35%, #2a211a 0%, #110d0a 100%) !important; }`,
    });

    // 1. Sculpted Closed Silk-Bound Cover + WebGL2 High-Render ASCII Engraving
    await page.waitForSelector('h1:has-text("Daily Chronicle")');
    await page.waitForTimeout(450);
    await assertWebGlAsciiRendered(page, '.engraving-plate canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '01-closed-cover.png') });
    console.log('✓ Captured 01-closed-cover.png');

    // 2. Open Cover -> Sculpted 2-Page Washi Ink Spread (Temple Lantern WebGL2 ASCII)
    await page.click('button[aria-label="Unclasp & Open"]');
    await page.waitForSelector('[aria-label="Left Page: The Day"]', { timeout: 3000 });
    await page.setViewportSize({ width: 1260, height: 800 });
    await page.waitForTimeout(550);
    await assertWebGlAsciiRendered(page, '.sumi-painting-frame canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '02-open-spread-washi.png') });
    console.log('✓ Captured 02-open-spread-washi.png');

    // 3. Mid-Flip 60fps Curved Page-Curl Physics Capture (interactive drag halfway!)
    const spreadBox = await page.locator('.curved-spread').boundingBox();
    if (!spreadBox) throw new Error('Spread bounding box unavailable');
    await page.mouse.move(spreadBox.x + 12, spreadBox.y + spreadBox.height * 0.55);
    await page.mouse.down();
    await page.mouse.move(spreadBox.x + spreadBox.width * 0.44, spreadBox.y + spreadBox.height * 0.52, {
      steps: 10,
    });
    await page.waitForTimeout(120);
    await page.screenshot({ path: path.join(OUT_DIR, '03-mid-page-curl.png') });
    console.log('✓ Captured 03-mid-page-curl.png');
    await page.mouse.up();
    await page.waitForTimeout(550);

    // 4. Flipped Spread — Mist Mountains & 5-Tier Pagoda High-Render ASCII
    const prevTitle = await page.inputValue('input[aria-label="Spread title"]');
    if (prevTitle !== 'First Rain Against the Paper Screen') {
      throw new Error(`Expected flipped spread title after drag-curl, got "${prevTitle}"`);
    }
    await assertWebGlAsciiRendered(page, '.sumi-painting-frame canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '04-flipped-pagoda-washi.png') });
    console.log('✓ Captured 04-flipped-pagoda-washi.png');

    // 5. Midnight Obsidian Theme + Temple Lantern / Koi Gallery Preview
    await page.click('button.washi-slip:has-text("Theme")');
    await page.click('button.theme-swatch:has-text("Midnight Obsidian")');
    await page.click('button.scene-btn:has-text("Koi Ripples")');
    await page.waitForTimeout(350);
    await assertWebGlAsciiRendered(page, '.gallery-preview canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '05-obsidian-gallery-koi.png') });
    console.log('✓ Captured 05-obsidian-gallery-koi.png');

    await page.click('button.scene-btn:has-text("Mist Mountains")');
    await page.click('button.washi-slip:has-text("Spread")');
    await page.waitForTimeout(450);
    await assertWebGlAsciiRendered(page, '.sumi-painting-frame canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '06-obsidian-pagoda-spread.png') });
    console.log('✓ Captured 06-obsidian-pagoda-spread.png');

    // 6. Cedar Wooden Library Shelf
    await page.click('button.washi-slip:has-text("Shelf")');
    await page.setViewportSize({ width: 1040, height: 720 });
    await page.waitForSelector('h1:has-text("SUTRA Library")');
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(OUT_DIR, '07-wooden-bookshelf.png') });
    console.log('✓ Captured 07-wooden-bookshelf.png');

    if (errors.length > 0) {
      throw new Error(`Console/page errors detected:\n${errors.join('\n')}`);
    }

    console.log('ALL PLAYWRIGHT WEBGL2 E2E & VISUAL ASSERTIONS PASSED.');
  } finally {
    if (browser) await browser.close();
    previewProc.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
