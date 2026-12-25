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

    // Transparent premultiplied WebGL2 ink shader: verify genuine inked pixels (alpha > 36)!
    let inked = 0;
    for (let i = 0; i < pixels.length; i += 16) {
      if (pixels[i + 3] > 36) inked++;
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

    page.on('pageerror', (err) => {
      console.error(`[pageerror] ${err.message}`);
      errors.push(`pageerror: ${err.message}`);
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        console.error(`[console.error] ${msg.text()}`);
        errors.push(`console.error: ${msg.text()}`);
      }
      if (msg.type() === 'warning') console.warn(`[browser warn] ${msg.text()}`);
    });

    await page.goto(url, { waitUntil: 'networkidle' });

    // 1. Pure Floating 3D Edo Book Cover — Edo Bamboo Tiger (hand-torn deckle Washi + hemp stitching + leather spine!)
    await page.waitForSelector('button[aria-label="Unclasp & Open"]');
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(OUT_DIR, '01-3d-floating-edo-tiger-cover.png') });
    console.log('✓ Captured 01-3d-floating-edo-tiger-cover.png');

    // 2. Cycle Cover Art Style -> Ancient Edo Snow Leopard (Yuki-hyō) on the 3D Floating Book!
    await page.click('button[aria-label="Cycle Edo Cover Art Style"]');
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(OUT_DIR, '02-3d-floating-snow-leopard-cover.png') });
    console.log('✓ Captured 02-3d-floating-snow-leopard-cover.png');

    // 3. Unclasp -> Real 3D Arched & Hand-Deckled Open Spread (Transparent Ink-Soaked Tiger ASCII + Blended Stamps!)
    await page.click('button[aria-label="Unclasp & Open"]');
    await page.waitForSelector('[aria-label="Left Page: The Day"]', { timeout: 6500 });
    await page.waitForTimeout(650);
    await assertWebGlAsciiRendered(page, '.sumi-plate canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '03-3d-open-blended-ink-spread.png') });
    console.log('✓ Captured 03-3d-open-blended-ink-spread.png');

    // 4. Floating Workshop Popup -> Edo Tiger, Snow Leopard, Kitsune & Lantern Yōkai Dual-Tone ASCII Stamps!
    await page.click('button.workshop-trigger');
    await page.waitForSelector('[aria-label="SUTRA Ink & Stamp Workshop"]');
    await page.click('button[aria-label="Warm Joy (Lantern Yōkai)"]');
    await page.click('button[aria-label="Longing (Kitsune Yōkai)"]');
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(OUT_DIR, '04-floating-workshop-yokai-stamps.png') });
    console.log('✓ Captured 04-floating-workshop-yokai-stamps.png');

    // 5. Floating Workshop -> Paper & Ink Gallery -> Kitsune & Foxfire Yōkai in Braille 8x + Andon Oil-Lamp
    await page.click('button.ws-tab:has-text("Paper & Ink")');
    await page.click('button.sc-btn:has-text("Kitsune")');
    await page.click('button.pal-btn:has-text("Andon Oil-Lamp")');
    await page.waitForTimeout(550);
    await assertWebGlAsciiRendered(page, '.ws-gallery-canvas canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '05-workshop-kitsune-yokai-gallery.png') });
    console.log('✓ Captured 05-workshop-kitsune-yokai-gallery.png');

    // 6. Close Workshop & Flip Previous Folio -> Edo Snow Leopard Blended into Andon Oil-Lamp Washi!
    await page.click('button[aria-label="Close Workshop"]');
    await page.waitForTimeout(250);
    await page.click('button[aria-label="Flip to previous spread"]');
    await page.waitForTimeout(850);
    await assertWebGlAsciiRendered(page, '.sumi-plate canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '06-3d-snow-leopard-andon-spread.png') });
    console.log('✓ Captured 06-3d-snow-leopard-andon-spread.png');

    // 7. Real 3D Spine-Out Library Shelf (hovering middle spine to slide it forward!)
    await page.click('button[aria-label="Library Shelf"]');
    await page.waitForSelector('h1:has-text("SUTRA Library")');
    await page.waitForTimeout(700);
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
