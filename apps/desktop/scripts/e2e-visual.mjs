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

    const bgR = pixels[0];
    const bgG = pixels[1];
    const bgB = pixels[2];
    let inked = 0;
    for (let i = 0; i < pixels.length; i += 16) {
      const diff =
        Math.abs(pixels[i] - bgR) +
        Math.abs(pixels[i + 1] - bgG) +
        Math.abs(pixels[i + 2] - bgB);
      if (diff > 36) inked++;
    }
    return { ok: inked > 120, width: w, height: h, inkedSamples: inked };
  }, selector);

  if (!stats.ok) {
    throw new Error(`WebGL2 canvas check failed for ${selector}: ${JSON.stringify(stats)}`);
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
      viewport: { width: 1240, height: 820 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();

    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
      if (msg.type() === 'warning') console.warn(`[browser warn] ${msg.text()}`);
    });

    await page.goto(url, { waitUntil: 'networkidle' });

    // 1. Real 3D Held Book Cover (woven cloth + stitched leather spine + brass clasp + ASCII plate)
    await page.waitForSelector('h1:has-text("Daily Chronicle")');
    await page.waitForTimeout(850);
    await page.screenshot({ path: path.join(OUT_DIR, '01-3d-held-book-cover.png') });
    console.log('✓ Captured 01-3d-held-book-cover.png');

    // 2. Real 3D Hinged Cover Unfold Animation (captured mid-swing!)
    await page.click('button[aria-label="Unclasp & Open"]');
    await page.waitForTimeout(360);
    await page.screenshot({ path: path.join(OUT_DIR, '02-3d-cover-unfolding-mid.png') });
    console.log('✓ Captured 02-3d-cover-unfolding-mid.png');

    // 3. Real 3D Gently Arched Open Book Spread (ZERO right-side tabs + dual-tone Braille-ASCII stamps!)
    await page.waitForSelector('[aria-label="Left Page: The Day"]', { timeout: 3500 });
    await page.waitForTimeout(650);
    await assertWebGlAsciiRendered(page, '.sumi-plate canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '03-3d-open-arched-spread.png') });
    console.log('✓ Captured 03-3d-open-arched-spread.png');

    // 4. Floating Workshop Popup (Shuniku dish + 8 Ultra-High-Render Dual-Tone Braille-ASCII Stamps!)
    await page.click('button.workshop-trigger');
    await page.waitForSelector('[aria-label="SUTRA Ink & Stamp Workshop"]');
    await page.click('button[aria-label="Warm Joy (Winter Plum)"]');
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(OUT_DIR, '04-floating-workshop-stamps.png') });
    console.log('✓ Captured 04-floating-workshop-stamps.png');

    // 5. Floating Workshop -> Paper & Ink Gallery (Great Wave in Directional ASCII + Andon Oil-Lamp)
    await page.click('button.ws-tab:has-text("Paper & Ink")');
    await page.click('button.sc-btn:has-text("Great Wave")');
    await page.click('.ws-gallery-head button:has-text("ASCII")');
    await page.click('button.pal-btn:has-text("Andon Oil-Lamp")');
    await page.waitForTimeout(550);
    await assertWebGlAsciiRendered(page, '.ws-gallery-canvas canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '05-workshop-ink-gallery-wave.png') });
    console.log('✓ Captured 05-workshop-ink-gallery-wave.png');

    // Close Workshop & switch back to Braille 8x, then capture REAL 3D Cylindrical Page Flip MID-CURL!
    await page.click('.ws-gallery-head button:has-text("Braille 8×")');
    await page.click('button[aria-label="Close Workshop"]');
    await page.waitForTimeout(250);
    await page.click('button[aria-label="Flip to previous spread"]');
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(OUT_DIR, '06-3d-page-flip-mid.png') });
    console.log('✓ Captured 06-3d-page-flip-mid.png');

    // Wait for flip to settle, then glide to the 3D SPINE-OUT LIBRARY SHELF & hover middle book!
    await page.waitForTimeout(600);
    await page.click('button[aria-label="Library Shelf"]');
    await page.waitForSelector('h1:has-text("SUTRA Library")');
    await page.waitForTimeout(700);
    // Hover over the center-left spine so Three.js raycaster physically slides it forward out of the shelf!
    await page.mouse.move(580, 410);
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(OUT_DIR, '07-3d-spine-out-library-shelf.png') });
    console.log('✓ Captured 07-3d-spine-out-library-shelf.png');

    if (errors.length > 0) {
      throw new Error(`Console/page errors detected:\n${errors.join('\n')}`);
    }

    console.log('ALL SUTRA 3D PLAYWRIGHT WEBGL2 E2E & VISUAL ASSERTIONS PASSED.');
  } finally {
    if (browser) await browser.close();
    previewProc.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
