/**
 * 60fps WebGL2 Museum-Grade Masterwork Sumi-e ASCII Shader Engine.
 *
 * Streams authentic Sumi-e / Edo Ukiyo-e & Song Dynasty paintings through a real-time
 * WebGL2 shader supporting three artistic character modes:
 * - `directional`: Sobel structure-tensor edge-aligned calligraphy + 64-glyph tonal ramp
 * - `braille`: True 2x4 sub-pixel Unicode Braille (8x micro-resolution per cell!)
 * - `kanji`: Signature SUTRA Kanji-Wash (curated Zen Kanji sorted by optical ink weight)
 *
 * Outputs transparent ink glyphs designed to multiply-blend straight into real aged Washi paper.
 */

import type { SumiSceneKind } from './bridge';
import { SCENE_CATALOG, type ThemePalette } from './themes';

export type AsciiRenderMode = 'directional' | 'braille' | 'kanji';

const DENSE_RAMP =
  " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";

// Directional edge stroke glyphs appended after the 64-ish density ramp:
// 0: horizontal `—`, 1: vertical `|`, 2: slash `/`, 3: backslash `\`
const EDGE_GLYPHS = '—|/\\';

// Curated Zen & nature Kanji ordered by optical ink coverage (airy -> deep sumi)
const KANJI_WASH_RAMP =
  ' 一丶ノ八人十川口山心木月水火竹石光花風雨空泉林松波雲雪道静夢海森墨霧響龍鬱';

const MOTION_ID: Record<string, number> = {
  wave: 0,
  mist: 1,
  dragon: 2,
  snow: 3,
  garden: 4,
  incense: 5,
};

const VERT_SRC = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);
out vec2 v_uv;
void main() {
  vec2 p = POS[gl_VertexID];
  v_uv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

const FRAG_SRC = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 outColor;

uniform sampler2D u_plate;
uniform sampler2D u_asciiAtlas;
uniform sampler2D u_brailleAtlas;
uniform sampler2D u_kanjiAtlas;

uniform vec2 u_grid;
uniform float u_time;
uniform float u_intensity;
uniform int u_motion;
uniform int u_mode; // 0 = directional, 1 = braille, 2 = kanji
uniform float u_denseCount;
uniform float u_asciiTotalCount;
uniform float u_kanjiCount;
uniform float u_plateReady;

uniform vec3 u_paperColor;
uniform vec3 u_inkMist;
uniform vec3 u_inkMid;
uniform vec3 u_inkDeep;
uniform vec3 u_vermilion;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.04 + vec2(13.7, 29.3);
    a *= 0.5;
  }
  return v;
}

// Samples the Sumi-e masterwork plate with gentle living motion and returns vec2(ink 0..1, vermilion 0..1)
vec2 samplePlate(vec2 uv) {
  // Subtle organic scene-specific flow advection
  vec2 p = uv;
  float t = u_time;
  float amp = 0.0045 + u_intensity * 0.0035;

  if (u_motion == 0) {
    // Great Wave: gentle rolling ocean swell in lower/left wave regions
    float waveMask = smoothstep(0.85, 0.15, uv.x) * smoothstep(0.95, 0.25, uv.y);
    p.x += sin(uv.y * 10.0 - t * 1.4) * amp * 1.3 * waveMask;
    p.y += cos(uv.x * 8.0 - t * 1.1) * amp * 0.9 * waveMask;
  } else if (u_motion == 1) {
    // Crane & Pine: gentle pine needle breeze sway
    p.x += sin(uv.y * 6.0 + t * 0.9) * amp * 0.8 * smoothstep(0.2, 0.95, uv.y);
  } else if (u_motion == 2) {
    // Cloud Dragon: swirling subtle cloud drift
    float swirl = fbm(vec2(uv.x * 3.5 + t * 0.14, uv.y * 3.5 - t * 0.08)) - 0.5;
    p += vec2(swirl, -swirl * 0.6) * amp * 2.0;
  } else if (u_motion == 3) {
    // Plum Blossoms in Snow: soft winter wind sway on upper twigs
    p.x += sin(uv.y * 5.0 + t * 0.85) * amp * 0.7 * uv.y;
  } else if (u_motion == 4) {
    // Zen Dry Garden: tranquil breathing shimmer across raked gravel
    p.x += sin(uv.y * 16.0 + t * 0.6) * amp * 0.35;
  } else {
    // Enso & Incense: rising curling heat shimmer above censer on right side
    float smokeMask = smoothstep(0.45, 0.72, uv.x) * smoothstep(0.32, 0.92, uv.y);
    p.x += sin(uv.y * 14.0 - t * 1.8) * amp * 2.4 * smokeMask;
  }

  p = clamp(p, 0.002, 0.998);

  if (u_plateReady < 0.5) {
    // Clean procedural fallback mist wash while texture loads (1-2 frames max)
    float m = fbm(vec2(p.x * 4.0 + t * 0.08, p.y * 4.0)) * 0.45;
    return vec2(m, 0.0);
  }

  // Flip Y because HTML images upload top-down while WebGL v_uv=0 is bottom
  vec3 rgb = texture(u_plate, vec2(p.x, 1.0 - p.y)).rgb;
  float luma = dot(rgb, vec3(0.2126, 0.7152, 0.0722));

  // Detect authentic cinnabar/vermilion accents (red crown, plum blossoms, incense ember)
  float redDom = clamp((rgb.r - max(rgb.g, rgb.b)) * 3.8, 0.0, 1.0);
  float ink = clamp((1.0 - luma) * 1.28 - 0.03, 0.0, 1.0);
  ink = max(ink, redDom * 0.90);

  // Add subtle live atmospheric particles (falling snow / drifting valley mist / spray / rising ash)
  if (u_motion == 3) {
    // Falling winter snow motes
    vec2 suv = vec2(uv.x * 38.0 + sin(uv.y * 4.0 + t * 0.7) * 1.4, uv.y * 22.0 + t * 1.35);
    float rnd = hash21(floor(suv));
    if (rnd > 0.935) {
      float d = length(fract(suv) - 0.5);
      ink = max(ink, smoothstep(0.34, 0.08, d) * 0.34);
    }
  } else if (u_motion == 1 || u_motion == 2) {
    // Drifting FBM mist veil gliding horizontally across lower valley
    float veil = fbm(vec2(uv.x * 3.6 - t * 0.12, uv.y * 5.0)) * smoothstep(0.68, 0.05, uv.y);
    ink = mix(ink, max(ink, veil * 0.32), 0.25);
  } else if (u_motion == 0) {
    // Subtle ocean sea-spray flecks
    vec2 sp = vec2(uv.x * 42.0 - t * 0.9, uv.y * 26.0 - t * 0.5);
    if (hash21(floor(sp)) > 0.96 && uv.y > 0.25 && uv.y < 0.78) {
      ink = max(ink, 0.26);
    }
  }

  return vec2(clamp(ink, 0.0, 1.0), redDom);
}

void main() {
  vec2 cellPos = v_uv * u_grid;
  vec2 cellId = floor(cellPos);
  vec2 localUv = fract(cellPos);
  vec2 invGrid = 1.0 / u_grid;
  vec2 centerUv = (cellId + 0.5) * invGrid;

  float glyphAlpha = 0.0;
  float density = 0.0;
  float redW = 0.0;

  if (u_mode == 1) {
    // TRUE 2x4 SUB-PIXEL UNICODE BRAILLE (8x spatial resolution per cell!)
    // Standard Braille dot bit mapping:
    // (0,0)=1, (0,1)=2, (0,2)=4, (1,0)=8, (1,1)=16, (1,2)=32, (0,3)=64, (1,3)=128
    float bits = 0.0;
    float sumInk = 0.0;
    float sumRed = 0.0;

    // Ordered sub-pixel threshold keeps delicate washes richly stippled instead of clipped
    float bayer[8] = float[8](0.18, 0.44, 0.26, 0.52, 0.36, 0.14, 0.48, 0.30);

    vec2 subStep = invGrid / vec2(2.0, 4.0);
    vec2 cellOrigin = cellId * invGrid;

    // Sample 8 sub-pixels (row 0 = top of cell -> high Y in WebGL uv)
    for (int dy = 0; dy < 4; dy++) {
      for (int dx = 0; dx < 2; dx++) {
        vec2 su = cellOrigin + vec2((float(dx) + 0.5) * subStep.x, (3.5 - float(dy)) * subStep.y);
        vec2 s = samplePlate(su);
        sumInk += s.x;
        sumRed = max(sumRed, s.y);
        int idx = dy * 2 + dx;
        float thresh = bayer[idx] * 0.72;
        if (s.x > thresh) {
          float bitVal = 0.0;
          if (dx == 0 && dy == 0) bitVal = 1.0;
          else if (dx == 0 && dy == 1) bitVal = 2.0;
          else if (dx == 0 && dy == 2) bitVal = 4.0;
          else if (dx == 1 && dy == 0) bitVal = 8.0;
          else if (dx == 1 && dy == 1) bitVal = 16.0;
          else if (dx == 1 && dy == 2) bitVal = 32.0;
          else if (dx == 0 && dy == 3) bitVal = 64.0;
          else bitVal = 128.0;
          bits += bitVal;
        }
      }
    }

    density = sumInk / 8.0;
    redW = sumRed;

    // Braille atlas is 16 cols x 16 rows (256 glyphs)
    float bx = mod(bits, 16.0);
    float by = floor(bits / 16.0);
    vec2 atlasUv = vec2((bx + localUv.x) / 16.0, (by + (1.0 - localUv.y)) / 16.0);
    glyphAlpha = texture(u_brailleAtlas, atlasUv).a;
  } else {
    // 2x2 supersample + Sobel gradient for Directional Calligraphy or SUTRA Kanji-Wash
    vec2 off = invGrid * 0.42;
    vec2 sC = samplePlate(centerUv);
    vec2 sL = samplePlate(centerUv - vec2(off.x, 0.0));
    vec2 sR = samplePlate(centerUv + vec2(off.x, 0.0));
    vec2 sU = samplePlate(centerUv + vec2(0.0, off.y));
    vec2 sD = samplePlate(centerUv - vec2(0.0, off.y));

    density = clamp(sC.x * 0.44 + (sL.x + sR.x + sU.x + sD.x) * 0.14, 0.0, 1.0);
    redW = max(sC.y, max(max(sL.y, sR.y), max(sU.y, sD.y)));

    if (u_mode == 2) {
      // Signature SUTRA Kanji-Wash Mode
      float kIdx = floor(pow(density, 0.88) * (u_kanjiCount - 1.0) + 0.5);
      vec2 atlasUv = vec2((kIdx + localUv.x) / u_kanjiCount, 1.0 - localUv.y);
      glyphAlpha = texture(u_kanjiAtlas, atlasUv).a;
    } else {
      // Structure-Aware Sobel Directional Calligraphy + 64-Glyph Tonal Ramp
      float gx = sR.x - sL.x;
      float gy = sU.x - sD.x;
      float edgeMag = length(vec2(gx, gy));

      float glyphIdx;
      if (edgeMag > 0.34 && density > 0.22 && density < 0.86) {
        // Tangent angle is perpendicular to gradient
        float ang = atan(gy, gx) + 1.5707963;
        float norm = mod(ang / 3.14159265 + 1.0, 1.0);
        // 0: horiz, 1: vert, 2: slash, 3: backslash
        float edgeSlot = 0.0;
        if (norm < 0.125 || norm >= 0.875) edgeSlot = 0.0;
        else if (norm < 0.375) edgeSlot = 2.0;
        else if (norm < 0.625) edgeSlot = 1.0;
        else edgeSlot = 3.0;
        glyphIdx = u_denseCount + edgeSlot;
      } else {
        glyphIdx = floor(pow(density, 0.90) * (u_denseCount - 1.0) + 0.5);
      }

      vec2 atlasUv = vec2((glyphIdx + localUv.x) / u_asciiTotalCount, 1.0 - localUv.y);
      glyphAlpha = texture(u_asciiAtlas, atlasUv).a;
    }
  }

  // Sumi-e ink tonal palette (MistWash -> MediumInk -> DeepSumi + authentic Cinnabar accent)
  vec3 inkColor = mix(u_inkMist, u_inkMid, smoothstep(0.14, 0.52, density));
  inkColor = mix(inkColor, u_inkDeep, smoothstep(0.52, 0.88, density));
  inkColor = mix(inkColor, u_vermilion, smoothstep(0.18, 0.65, redW) * 0.92);

  // Soft cotton-mulberry Washi grain & whisper-gentle warm edge tone baked into opaque shader
  float laid = sin(v_uv.y * 280.0) * 0.006;
  float fiber = (hash21(floor(v_uv * 380.0)) - 0.5) * 0.022;
  float edgeDist = min(min(v_uv.x, 1.0 - v_uv.x), min(v_uv.y, 1.0 - v_uv.y));
  float softEdge = smoothstep(0.14, 0.0, edgeDist) * (0.03 + fbm(v_uv * 7.0) * 0.028);
  vec3 paperBg = clamp(u_paperColor - vec3(softEdge * 0.7, softEdge * 0.85, softEdge) + vec3(laid + fiber, laid + fiber * 0.92, laid + fiber * 0.78), 0.0, 1.0);

  // Heavy raw pine-soot woodblock ink contrast + crisp high-render glyphs
  float washAlpha = smoothstep(0.06, 0.92, density) * 0.2;
  float strokeAlpha = glyphAlpha * smoothstep(0.03, 0.13, density) * (0.68 + density * 0.32);
  float finalAlpha = clamp(max(washAlpha, strokeAlpha), 0.0, 0.98);

  vec3 composed = mix(paperBg, inkColor, finalAlpha);
  outColor = vec4(composed, 1.0);
}
`;

function hexToRgb01(hex: string): [number, number, number] {
  const cleaned = hex.replace('#', '');
  if (cleaned.length !== 6) return [0.12, 0.1, 0.08];
  return [
    Number.parseInt(cleaned.slice(0, 2), 16) / 255,
    Number.parseInt(cleaned.slice(2, 4), 16) / 255,
    Number.parseInt(cleaned.slice(4, 6), 16) / 255,
  ];
}

function buildLinearAtlas(glyphs: string, cellW: number, cellH: number, font: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const chars = Array.from(glyphs);
  const canvas = document.createElement('canvas');
  canvas.width = chars.length * cellW;
  canvas.height = cellH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffffff';
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], i * cellW + cellW * 0.5, cellH * 0.54);
  }
  return canvas;
}

function buildBrailleAtlas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cellW = 16;
  const cellH = 24;
  const canvas = document.createElement('canvas');
  canvas.width = 16 * cellW;
  canvas.height = 16 * cellH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffffff';

  // Render crisp geometric 2x4 Braille dots directly so every Windows/Android font matches 100% identically!
  const dotBits: [number, number, number][] = [
    [0, 0, 1],
    [0, 1, 2],
    [0, 2, 4],
    [1, 0, 8],
    [1, 1, 16],
    [1, 2, 32],
    [0, 3, 64],
    [1, 3, 128],
  ];

  for (let code = 0; code < 256; code++) {
    const gx = (code % 16) * cellW;
    const gy = Math.floor(code / 16) * cellH;
    for (const [dx, dy, bit] of dotBits) {
      if ((code & bit) !== 0) {
        const cx = gx + (dx === 0 ? 4.8 : 11.2);
        const cy = gy + 3.4 + dy * 5.6;
        ctx.beginPath();
        ctx.arc(cx, cy, 2.25, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  return canvas;
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Failed to create WebGL2 shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) ?? 'unknown shader error';
    gl.deleteShader(shader);
    throw new Error(`WebGL2 shader compile failed: ${log}`);
  }
  return shader;
}

function uploadCanvasTexture(gl: WebGL2RenderingContext, source: HTMLCanvasElement): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  return tex;
}

// Shared loaded HTMLImageElement cache across all canvas instances
const imageCache = new Map<string, HTMLImageElement>();

function loadSceneImage(url: string): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  const cached = imageCache.get(url);
  if (cached) return cached;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = url;
  imageCache.set(url, img);
  return img;
}

export interface GpuAsciiRenderer {
  resize: (cssWidth: number, cssHeight: number) => void;
  render: (
    scene: SumiSceneKind,
    palette: ThemePalette,
    timeSeconds: number,
    intensity: number,
    mode?: AsciiRenderMode,
    densityScale?: number,
  ) => void;
  dispose: () => void;
}

export function createGpuAsciiRenderer(canvas: HTMLCanvasElement): GpuAsciiRenderer | null {
  let gl: WebGL2RenderingContext | null = null;
  try {
    gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
  } catch {
    gl = null;
  }
  if (!gl) return null;

  const asciiString = DENSE_RAMP + EDGE_GLYPHS;
  const asciiCanvas = buildLinearAtlas(
    asciiString,
    16,
    24,
    '700 18px "Cascadia Mono", "JetBrains Mono", Consolas, monospace',
  );
  const brailleCanvas = buildBrailleAtlas();
  const kanjiCanvas = buildLinearAtlas(
    KANJI_WASH_RAMP,
    24,
    24,
    '700 19px "Yu Mincho", "Hiragino Mincho ProN", "MS Mincho", serif',
  );
  if (!asciiCanvas || !brailleCanvas || !kanjiCanvas) return null;

  let program: WebGLProgram;
  let vs: WebGLShader;
  let fs: WebGLShader;
  try {
    vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    const prog = gl.createProgram();
    if (!prog) return null;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(prog) ?? 'link error';
      gl.deleteProgram(prog);
      throw new Error(`WebGL2 link error: ${log}`);
    }
    program = prog;
  } catch (err) {
    console.warn('[SUTRA GPU ASCII] Falling back from WebGL2:', err);
    return null;
  }

  const vao = gl.createVertexArray();
  const asciiTex = uploadCanvasTexture(gl, asciiCanvas);
  const brailleTex = uploadCanvasTexture(gl, brailleCanvas);
  const kanjiTex = uploadCanvasTexture(gl, kanjiCanvas);

  const plateTextures = new Map<string, WebGLTexture>();
  const fallbackPlateTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, fallbackPlateTex);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array([255, 255, 255, 255]),
  );

  const loc = {
    plate: gl.getUniformLocation(program, 'u_plate'),
    asciiAtlas: gl.getUniformLocation(program, 'u_asciiAtlas'),
    brailleAtlas: gl.getUniformLocation(program, 'u_brailleAtlas'),
    kanjiAtlas: gl.getUniformLocation(program, 'u_kanjiAtlas'),
    grid: gl.getUniformLocation(program, 'u_grid'),
    time: gl.getUniformLocation(program, 'u_time'),
    intensity: gl.getUniformLocation(program, 'u_intensity'),
    motion: gl.getUniformLocation(program, 'u_motion'),
    mode: gl.getUniformLocation(program, 'u_mode'),
    denseCount: gl.getUniformLocation(program, 'u_denseCount'),
    asciiTotalCount: gl.getUniformLocation(program, 'u_asciiTotalCount'),
    kanjiCount: gl.getUniformLocation(program, 'u_kanjiCount'),
    plateReady: gl.getUniformLocation(program, 'u_plateReady'),
    paperColor: gl.getUniformLocation(program, 'u_paperColor'),
    inkMist: gl.getUniformLocation(program, 'u_inkMist'),
    inkMid: gl.getUniformLocation(program, 'u_inkMid'),
    inkDeep: gl.getUniformLocation(program, 'u_inkDeep'),
    vermilion: gl.getUniformLocation(program, 'u_vermilion'),
  };

  const ctx = gl;
  const denseCount = Array.from(DENSE_RAMP).length;
  const asciiTotalCount = Array.from(asciiString).length;
  const kanjiCount = Array.from(KANJI_WASH_RAMP).length;

  function resolvePlateTexture(url: string): { tex: WebGLTexture | null; ready: boolean } {
    const existing = plateTextures.get(url);
    if (existing) return { tex: existing, ready: true };

    const img = loadSceneImage(url);
    if (img && img.complete && img.naturalWidth > 0) {
      const tex = ctx.createTexture();
      if (tex) {
        ctx.bindTexture(ctx.TEXTURE_2D, tex);
        ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.CLAMP_TO_EDGE);
        ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.CLAMP_TO_EDGE);
        ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.LINEAR);
        ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAG_FILTER, ctx.LINEAR);
        ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA, ctx.RGBA, ctx.UNSIGNED_BYTE, img);
        plateTextures.set(url, tex);
        return { tex, ready: true };
      }
    }
    return { tex: fallbackPlateTex, ready: false };
  }

  let cachedCssW = 480;
  let cachedCssH = 240;

  return {
    resize(cssWidth, cssHeight) {
      if (cssWidth > 16 && cssHeight > 16) {
        cachedCssW = cssWidth;
        cachedCssH = cssHeight;
      }
    },

    render(
      scene,
      palette,
      timeSeconds,
      intensity,
      mode = 'braille',
      densityScale = 1.0,
    ) {
      const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 1.5) : 1;
      const cssW = cachedCssW;
      const cssH = cachedCssH;
      const pw = Math.max(2, Math.round(cssW * dpr));
      const ph = Math.max(2, Math.round(cssH * dpr));

      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }

      const meta = SCENE_CATALOG[scene];
      const { tex: plateTex, ready: plateReady } = resolvePlateTexture(meta.plateUrl);

      // Mode-tuned micro-glyph cell dimensions for museum-grade detail
      let cellPxW = 3.8;
      let cellPxH = 6.2;
      if (mode === 'braille') {
        // Each Braille cell packs 2x4 dots -> 140x50 cells = 280x200 effective ink dots!
        cellPxW = 4.2 / Math.max(0.5, densityScale);
        cellPxH = cellPxW * 1.55;
      } else if (mode === 'kanji') {
        cellPxW = 7.6 / Math.max(0.5, densityScale);
        cellPxH = cellPxW * 1.04;
      } else {
        cellPxW = 3.5 / Math.max(0.5, densityScale);
        cellPxH = cellPxW * 1.62;
      }

      const cols = Math.max(48, Math.min(220, Math.round(cssW / cellPxW)));
      const rows = Math.max(22, Math.min(110, Math.round(cssH / cellPxH)));

      ctx.viewport(0, 0, pw, ph);
      ctx.clearColor(0, 0, 0, 0);
      ctx.clear(ctx.COLOR_BUFFER_BIT);
      ctx.useProgram(program);
      ctx.bindVertexArray(vao);

      ctx.activeTexture(ctx.TEXTURE0);
      ctx.bindTexture(ctx.TEXTURE_2D, plateTex);
      ctx.uniform1i(loc.plate, 0);

      ctx.activeTexture(ctx.TEXTURE1);
      ctx.bindTexture(ctx.TEXTURE_2D, asciiTex);
      ctx.uniform1i(loc.asciiAtlas, 1);

      ctx.activeTexture(ctx.TEXTURE2);
      ctx.bindTexture(ctx.TEXTURE_2D, brailleTex);
      ctx.uniform1i(loc.brailleAtlas, 2);

      ctx.activeTexture(ctx.TEXTURE3);
      ctx.bindTexture(ctx.TEXTURE_2D, kanjiTex);
      ctx.uniform1i(loc.kanjiAtlas, 3);

      const modeNum = mode === 'braille' ? 1 : mode === 'kanji' ? 2 : 0;
      ctx.uniform2f(loc.grid, cols, rows);
      ctx.uniform1f(loc.time, timeSeconds);
      ctx.uniform1f(loc.intensity, Math.max(0.15, Math.min(1.0, intensity)));
      ctx.uniform1i(loc.motion, MOTION_ID[meta.motionKind] ?? 0);
      ctx.uniform1i(loc.mode, modeNum);
      ctx.uniform1f(loc.denseCount, denseCount);
      ctx.uniform1f(loc.asciiTotalCount, asciiTotalCount);
      ctx.uniform1f(loc.kanjiCount, kanjiCount);
      ctx.uniform1f(loc.plateReady, plateReady ? 1.0 : 0.0);

      const paper = hexToRgb01(palette.paperBase);
      const mist = hexToRgb01(palette.inkMist);
      const mid = hexToRgb01(palette.inkMuted);
      const deep = hexToRgb01(palette.inkPrimary);
      const vermilion = hexToRgb01(palette.vermilion);

      ctx.uniform3f(loc.paperColor, paper[0], paper[1], paper[2]);
      ctx.uniform3f(loc.inkMist, mist[0], mist[1], mist[2]);
      ctx.uniform3f(loc.inkMid, mid[0], mid[1], mid[2]);
      ctx.uniform3f(loc.inkDeep, deep[0], deep[1], deep[2]);
      ctx.uniform3f(loc.vermilion, vermilion[0], vermilion[1], vermilion[2]);

      ctx.drawArrays(ctx.TRIANGLES, 0, 3);
    },

    dispose() {
      for (const tex of plateTextures.values()) {
        ctx.deleteTexture(tex);
      }
      plateTextures.clear();
      if (fallbackPlateTex) ctx.deleteTexture(fallbackPlateTex);
      if (asciiTex) ctx.deleteTexture(asciiTex);
      if (brailleTex) ctx.deleteTexture(brailleTex);
      if (kanjiTex) ctx.deleteTexture(kanjiTex);
      ctx.deleteVertexArray(vao);
      ctx.deleteProgram(program);
      ctx.deleteShader(vs);
      ctx.deleteShader(fs);
    },
  };
}
