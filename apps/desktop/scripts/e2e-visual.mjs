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
      // poll until ready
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

    // Opaque alpha:false shader blends heavy pine-soot ink onto singed Washi paperBase; check real contrast!
    const bgR = pixels[0];
    const bgG = pixels[1];
    const bgB = pixels[2];
    let inked = 0;
    for (let i = 0; i < pixels.length; i += 16) {
      const diff =
        Math.abs(pixels[i] - bgR) +
        Math.abs(pixels[i + 1] - bgG) +
        Math.abs(pixels[i + 2] - bgB);
      if (diff > 42) inked++;
    }
    return { ok: inked > 140, width: w, height: h, inkedSamples: inked };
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
      viewport: { width: 1220, height: 800 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();

    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
      if (msg.type() === 'warning') console.warn(`[browser warn] ${msg.text()}`);
    });

    await page.goto(url, { waitUntil: 'networkidle' });

    // 1. Floating Rough Burnt-Edge Charred Aizome Wahon Cover + Heavy ASCII Plate (ZERO box/bars)
    await page.waitForSelector('h1:has-text("Daily Chronicle")');
    await page.waitForTimeout(650);
    await assertWebGlAsciiRendered(page, '.ezoshi-washi-plate canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '01-burnt-wahon-cover.png') });
    console.log('✓ Captured 01-burnt-wahon-cover.png');

    // 2. Unclasp & Open -> Burnt Fukurotoji Spread + Etched Heavy Braille-ASCII Stamps on Right Page
    await page.click('button[aria-label="Unclasp & Open"]');
    await page.waitForSelector('[aria-label="Left Page: The Day"]', { timeout: 3000 });
    await page.waitForTimeout(650);
    await assertWebGlAsciiRendered(page, '.sumi-art-box canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '02-open-burnt-folio.png') });
    console.log('✓ Captured 02-open-burnt-folio.png');

    // 3. In-Book 朱 Stamps Leaf -> Shuniku Paste Well + 8 Heavy Braille-ASCII Woodblock Stamps
    await page.click('button.edge-slip:has-text("Stamps")');
    await page.waitForSelector('[aria-label="Heavy Braille-ASCII Woodblock Stamp Rack"]');
    await page.click('button[aria-label="Warm Joy (Winter Plum)"]');
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT_DIR, '03-inbook-shuniku-stamps.png') });
    console.log('✓ Captured 03-inbook-shuniku-stamps.png');

    // 4. In-Book 貼 Etch Leaf -> Photo→ASCII Studio + Secret Flap / Time Capsule / Burn Rituals
    await page.click('button.edge-slip:has-text("Etch")');
    await page.waitForSelector('[aria-label="Secret Flap, Time Capsule & Burn Ritual"]');
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, '04-inbook-etch-rituals.png') });
    console.log('✓ Captured 04-inbook-etch-rituals.png');

    // 5. In-Book 墨 Ink Leaf -> Great Wave & Fuji in Directional ASCII Mode
    await page.click('button.edge-slip:has-text("Ink")');
    await page.waitForSelector('[aria-label="Heavy ASCII Masterwork Gallery"]');
    await page.click('button.scene-btn:has-text("Great Wave")');
    await page.click('button.ascii-chop:has-text("ASCII")');
    await page.waitForTimeout(550);
    await assertWebGlAsciiRendered(page, '.sumi-art-box.gallery canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '05-ink-gallery-great-wave.png') });
    console.log('✓ Captured 05-ink-gallery-great-wave.png');

    // 6. Switch to Andon Oil-Lamp Smoked Parchment -> Previous Folio (Crane & Pine) + Unfolded Secret Flap
    await page.click('button.palette-opt:has-text("Andon Oil-Lamp")');
    await page.click('button.ascii-chop:has-text("Braille 8×")');
    await page.click('button.edge-slip:has-text("Folio")');
    await page.click('button[aria-label="Flip to previous spread"]');
    await page.waitForTimeout(700);
    await page.click('button.flap-toggle');
    await page.waitForTimeout(350);
    await assertWebGlAsciiRendered(page, '.sumi-art-box canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '06-andon-lamp-previous-flap.png') });
    console.log('✓ Captured 06-andon-lamp-previous-flap.png');

    // 7. Fanned Stack of Weathered Burnt Edo Books (ZERO surrounding box!)
    await page.click('button.edge-slip:has-text("Books")');
    await page.waitForSelector('h1:has-text("SUTRA Library")');
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(OUT_DIR, '07-fanned-burnt-books.png') });
    console.log('✓ Captured 07-fanned-burnt-books.png');

    if (errors.length > 0) {
      throw new Error(`Console/page errors detected:\n${errors.join('\n')}`);
    }

    console.log('ALL SUTRA BURNT-EDGE EDO BOOK-ONLY PLAYWRIGHT WEBGL2 E2E & VISUAL ASSERTIONS PASSED.');
  } finally {
    if (browser) await browser.close();
    previewProc.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
