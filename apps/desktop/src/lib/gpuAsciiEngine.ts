/**
 * 60fps WebGL2 GLSL High-Render Sumi-e ASCII Shader Engine.
 *
 * Computes continuous high-resolution Edo Japanese / ancient Chinese Sumi-e scenes
 * (Pagoda & Mist Mountains, Hanging Chochin Lantern, Bamboo Grove in Rain,
 * Courtyard Koi Pond, Curling Temple Incense, Torii Ink Storm) on the GPU and
 * quantizes them in real time through a 64-glyph optical-density ASCII atlas
 * at 140-200+ columns of razor-sharp micro-characters.
 */

import type { SumiSceneKind } from './bridge';
import type { ThemePalette } from './themes';

const ASCII_RAMP =
  " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";

const SCENE_INDEX: Record<SumiSceneKind, number> = {
  mist_mountains: 0,
  temple_lantern: 1,
  bamboo_rain: 2,
  koi_ripples: 3,
  incense_smoke: 4,
  storm_ink: 5,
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

uniform sampler2D u_atlas;
uniform vec2 u_resolution;
uniform vec2 u_grid;
uniform float u_time;
uniform float u_intensity;
uniform int u_scene;
uniform float u_glyphCount;

uniform vec3 u_paper;
uniform vec3 u_inkMist;
uniform vec3 u_inkMid;
uniform vec3 u_inkDeep;
uniform vec3 u_vermilion;
uniform vec3 u_gold;
uniform float u_isDark;

// --- Hash & FBM Noise -------------------------------------------------------
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = rot * p * 2.03 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
  return length(pa - ba * h);
}

float sdBox(vec2 p, vec2 b) {
  vec2 d = abs(p) - b;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}

// Returns vec3(inkDensity 0..1, vermilion 0..1, gold 0..1)
// uv.y = 0 at bottom, 1 at top.

// 0: Shan-shui Mist Mountains + 5-Tier Japanese Pagoda + Full Moon & Lake
vec3 sceneMistMountains(vec2 uv, float t, float intensity) {
  float ink = 0.0;
  float red = 0.0;
  float gold = 0.0;

  // Subtle sky wash & stars/mist
  float skyMist = fbm(vec2(uv.x * 3.5 + t * 0.04, uv.y * 4.0)) * 0.16 * smoothstep(0.3, 1.0, uv.y);
  ink = max(ink, skyMist);

  // Full Moon (upper right) with soft atmospheric halo
  vec2 moonPos = vec2(0.79, 0.78);
  vec2 mp = (uv - moonPos) * vec2(u_resolution.x / max(u_resolution.y, 1.0), 1.0);
  float moonDist = length(mp);
  float moonDisc = smoothstep(0.115, 0.095, moonDist);
  float moonHalo = exp(-moonDist * 6.5) * 0.68;
  float moonCrater = fbm(mp * 22.0) * 0.25 * moonDisc;
  gold = max(gold, moonDisc * (0.95 - moonCrater) + moonHalo * 0.55);
  ink = max(ink, moonDisc * 0.82 + moonHalo * 0.32);

  // Distant mountain range (pale sumi mist wash)
  float farRidge = 0.48 + 0.24 * fbm(vec2(uv.x * 2.4 + 1.2, 0.4)) + 0.08 * sin(uv.x * 4.8);
  if (uv.y < farRidge && uv.y > 0.22) {
    float shade = 0.22 + 0.14 * fbm(vec2(uv.x * 10.0, uv.y * 12.0));
    float ridgeLine = smoothstep(0.022, 0.0, abs(uv.y - farRidge)) * 0.30;
    ink = max(ink, shade + ridgeLine);
  }

  // Midground craggy peaks (medium sumi wash, pushed right so Pagoda stands cleanly against sky)
  float midRidge = 0.30 + 0.18 * fbm(vec2(uv.x * 3.6 + 4.7, 1.3))
                 + 0.22 * exp(-pow((uv.x - 0.64) * 4.2, 2.0))
                 + 0.12 * exp(-pow((uv.x - 0.88) * 5.0, 2.0));
  if (uv.y < midRidge && uv.y > 0.18) {
    float strata = fbm(vec2(uv.x * 16.0, uv.y * 22.0));
    float shade = mix(0.45, 0.76, strata) * smoothstep(0.18, midRidge, uv.y * 1.15);
    ink = max(ink, shade);
  }

  // Drifting volumetric sea of mist across valley
  float mistBand = exp(-pow((uv.y - 0.33) * 8.0, 2.0));
  float mistNoise = fbm(vec2(uv.x * 4.5 - t * (0.14 + intensity * 0.08), uv.y * 9.0 + t * 0.03));
  float mistMask = smoothstep(0.36, 0.78, mistNoise) * mistBand;
  ink = mix(ink, 0.10 + mistNoise * 0.10, mistMask * 0.88);

  // Foreground cliff promontory on left holding a tall 5-tier Japanese Pagoda
  float cliff = 0.20 + 0.11 * smoothstep(0.42, 0.12, uv.x) + 0.025 * fbm(vec2(uv.x * 14.0, 2.0));
  if (uv.y < cliff && uv.x < 0.46) {
    float rock = 0.80 + 0.18 * fbm(uv * 24.0);
    ink = max(ink, rock);
  }

  // Tall iconic 5-tier Pagoda silhouette at x = 0.24, base y = 0.29 -> spire top y = 0.88
  vec2 pagBase = vec2(0.24, 0.29);
  if (abs(uv.x - pagBase.x) < 0.16 && uv.y >= pagBase.y - 0.02 && uv.y <= pagBase.y + 0.62) {
    for (int tier = 0; tier < 5; tier++) {
      float ft = float(tier);
      float ty = pagBase.y + ft * 0.088;
      float halfW = 0.105 - ft * 0.013;
      float bodyW = halfW * 0.54;
      // Tier wall
      if (abs(uv.x - pagBase.x) < bodyW && uv.y >= ty && uv.y <= ty + 0.064) {
        ink = max(ink, 0.94);
        // Warm glowing shrine windows on tiers 0, 2, 4
        if ((tier == 0 || tier == 2) && abs(uv.x - pagBase.x) < 0.012 && uv.y > ty + 0.014 && uv.y < ty + 0.044) {
          gold = max(gold, 1.0);
          red = max(red, 0.45);
        }
      }
      // Bold sweeping upturned Japanese roof eaves
      float dx = abs(uv.x - pagBase.x);
      float roofCurve = ty + 0.058 + pow(dx / max(halfW, 0.01), 2.0) * 0.026;
      if (dx < halfW && uv.y >= roofCurve - 0.022 && uv.y <= roofCurve + 0.012) {
        ink = max(ink, 1.0);
      }
    }
    // Tall Sorin pagoda spire
    if (abs(uv.x - pagBase.x) < 0.006 && uv.y >= pagBase.y + 0.44 && uv.y <= pagBase.y + 0.59) {
      ink = max(ink, 0.98);
    }
  }

  // Pine tree silhouettes perched next to pagoda
  for (int p = 0; p < 2; p++) {
    vec2 tp = p == 0 ? vec2(0.11, 0.35) : vec2(0.34, 0.30);
    float trunk = sdSegment(uv, tp, tp + vec2(0.012, 0.095));
    if (trunk < 0.007) ink = max(ink, 0.94);
    for (int b = 0; b < 3; b++) {
      float fb = float(b);
      vec2 bp = tp + vec2((fb - 1.0) * 0.028, 0.055 + fb * 0.025);
      vec2 d = (uv - bp) * vec2(1.0, 2.8);
      if (length(d) < 0.036 + 0.01 * noise(uv * 40.0)) {
        ink = max(ink, 0.88);
      }
    }
  }

  // Quiet lake at bottom with shimmering moon reflection
  if (uv.y < 0.20) {
    float waterWave = sin(uv.y * 95.0 - t * 2.4 + fbm(vec2(uv.x * 12.0, uv.y * 18.0)) * 4.0);
    float baseWater = 0.20 + 0.12 * smoothstep(0.0, 0.20, uv.y) + max(0.0, waterWave) * 0.14;
    ink = max(ink, baseWater);

    // Moon shimmer column on water
    float reflWidth = 0.025 + (0.20 - uv.y) * 0.28;
    float shimmer = exp(-pow((uv.x - moonPos.x + sin(uv.y * 60.0 + t * 2.8) * 0.014) / reflWidth, 2.0));
    float rippleCut = smoothstep(-0.2, 0.6, waterWave);
    gold = max(gold, shimmer * rippleCut * 0.85);
    ink = max(ink, shimmer * rippleCut * 0.65);
  }

  // Distant ink birds gliding across sky
  for (int b = 0; b < 3; b++) {
    float fb = float(b);
    vec2 bird = vec2(fract(0.45 + fb * 0.065 + t * 0.025), 0.72 + fb * 0.045 + sin(t * 2.2 + fb) * 0.01);
    vec2 bd = uv - bird;
    float wing = abs(bd.y - abs(bd.x) * (0.45 + 0.35 * sin(t * 5.0 + fb * 2.0)));
    if (abs(bd.x) < 0.022 && wing < 0.0045) {
      ink = max(ink, 0.82);
    }
  }

  return vec3(clamp(ink, 0.0, 1.0), clamp(red, 0.0, 1.0), clamp(gold, 0.0, 1.0));
}

// 1: Hanging Ribbed Edo Chochin Paper Lantern + Temple Eaves + Drifting Fireflies
vec3 sceneTempleLantern(vec2 uv, float t, float intensity) {
  float ink = 0.0;
  float red = 0.0;
  float gold = 0.0;
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);

  // Subtle ambient drifting temple courtyard mist
  ink = max(ink, fbm(vec2(uv.x * 3.0 + t * 0.06, uv.y * 3.0)) * 0.16);

  // Sweeping wooden temple roof eave arching gracefully across upper left corner only
  float eaveY = 0.80 + pow(clamp(uv.x / 0.62, 0.0, 1.0), 1.45) * 0.24;
  if (uv.x < 0.62 && uv.y > eaveY) {
    float tile = 0.78 + 0.18 * sin(uv.x * 75.0);
    ink = max(ink, tile);
  }
  // Curved hanging wooden bracket arm extending from roof eave to lantern hook
  if (sdSegment(uv, vec2(0.28, 0.92), vec2(0.50, 0.92)) < 0.014) {
    ink = max(ink, 0.95);
  }

  // Pendulum lantern center
  float swing = sin(t * 0.95) * 0.032;
  vec2 anchor = vec2(0.50, 0.94);
  vec2 center = vec2(0.50 + swing, 0.50);

  // Hanging iron chain from eave to lantern
  float chain = sdSegment(uv, anchor, center + vec2(0.0, 0.25));
  if (chain < 0.0055) ink = max(ink, 0.94);

  // Volumetric warm radial light bloom around lantern
  vec2 lp = (uv - center) * vec2(aspect, 1.0);
  float dist = length(lp);
  float flicker = 0.92 + 0.08 * sin(t * 7.3) * cos(t * 4.1);
  float halo = exp(-dist * 2.7) * 0.65 * flicker;
  gold = max(gold, halo * 0.62);
  red = max(red, halo * 0.34);
  ink = max(ink, halo * 0.38);

  // Sculpted Chochin lantern ovoid body
  vec2 oval = vec2(lp.x / 0.24, lp.y / 0.26);
  float r = length(oval);
  if (r < 1.0) {
    // Inner glowing candle core + warm vermilion paper gradient
    float core = exp(-length(lp * vec2(2.6, 2.2)) * 2.1) * flicker;
    float rib = smoothstep(0.72, 0.96, abs(sin(lp.y * 42.0)));
    float rimShade = smoothstep(0.45, 1.0, r);

    ink = max(ink, 0.42 + core * 0.45 + rimShade * 0.48 + rib * 0.26);
    red = max(red, (0.85 - core * 0.4) * (1.0 - rimShade * 0.35));
    gold = max(gold, core * 1.15);

    // Subtle Kanji brushwork silhouette inside the glowing lantern
    float strokeV = smoothstep(0.024, 0.008, abs(lp.x)) * smoothstep(0.12, 0.08, abs(lp.y));
    float strokeH = smoothstep(0.020, 0.007, abs(lp.y - 0.01)) * smoothstep(0.09, 0.05, abs(lp.x));
    float kanji = max(strokeV, strokeH);
    ink = max(ink, kanji * 0.92);
    red *= (1.0 - kanji * 0.7);
    gold *= (1.0 - kanji * 0.7);
  }

  // Lacquered wooden top & bottom caps
  float topCap = sdBox(lp - vec2(0.0, 0.265), vec2(0.13, 0.028));
  float botCap = sdBox(lp - vec2(0.0, -0.265), vec2(0.115, 0.026));
  if (topCap < 0.0 || botCap < 0.0) {
    ink = max(ink, 0.98);
    red *= 0.2;
    gold *= 0.2;
  }

  // Swaying vermilion silk tassel hanging beneath lantern
  vec2 tTop = center - vec2(0.0, 0.28);
  vec2 tBot = tTop + vec2(swing * 1.8, -0.17);
  float tassel = sdSegment(uv, tTop, tBot);
  if (tassel < 0.014 * smoothstep(0.0, 1.0, (tTop.y - uv.y) * 5.0 + 0.35)) {
    ink = max(ink, 0.82);
    red = max(red, 0.92);
  }

  // Drifting warm fireflies across courtyard
  int fireflies = int(8.0 + intensity * 10.0);
  for (int i = 0; i < 18; i++) {
    if (i >= fireflies) break;
    float fi = float(i);
    vec2 fpos = vec2(
      0.5 + 0.43 * cos(t * (0.28 + fi * 0.04) + fi * 2.3),
      0.46 + 0.36 * sin(t * (0.37 + fi * 0.03) + fi * 1.7)
    );
    float fd = length((uv - fpos) * vec2(aspect, 1.0));
    float pulse = 0.45 + 0.55 * sin(t * 2.8 + fi * 1.9);
    float glow = exp(-fd * 24.0) * pulse;
    gold = max(gold, glow * 1.1);
    ink = max(ink, glow * 0.92);
  }

  return vec3(clamp(ink, 0.0, 1.0), clamp(red, 0.0, 1.0), clamp(gold, 0.0, 1.0));
}

// 2: Layered Edo Bamboo Grove Swaying in Diagonal Ink Rain
vec3 sceneBambooRain(vec2 uv, float t, float intensity) {
  float ink = 0.0;
  float red = 0.0;
  float gold = 0.0;

  // Misty rainfall backdrop wash
  ink = max(ink, fbm(vec2(uv.x * 3.0 + t * 0.08, uv.y * 2.5)) * 0.20);

  // Diagonal animated rain streaks (2 parallax depth layers)
  for (int layer = 0; layer < 2; layer++) {
    float fl = float(layer);
    float speed = (layer == 0 ? 1.8 : 1.1) * (0.7 + intensity * 0.6);
    vec2 ruv = vec2(uv.x * (54.0 + fl * 32.0) + uv.y * 14.0, uv.y * (14.0 + fl * 8.0) + t * speed * 6.0);
    vec2 cell = floor(ruv);
    vec2 frac = fract(ruv);
    float rnd = hash21(cell + fl * 19.0);
    if (rnd > (0.86 - intensity * 0.08)) {
      float streak = smoothstep(0.18, 0.0, abs(frac.x - 0.5)) * smoothstep(0.0, 0.35, frac.y) * smoothstep(1.0, 0.45, frac.y);
      ink = max(ink, streak * (layer == 0 ? 0.68 : 0.36));
    }
  }

  // 7 layered bamboo stalks (back mist stalks + bold foreground stalks)
  const float STALK_X[7] = float[7](0.09, 0.19, 0.31, 0.54, 0.72, 0.83, 0.92);
  const float STALK_W[7] = float[7](0.017, 0.011, 0.008, 0.007, 0.010, 0.018, 0.013);
  const float STALK_DEPTH[7] = float[7](0.96, 0.72, 0.46, 0.38, 0.62, 0.94, 0.78);

  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    float sway = sin(t * (0.85 + fi * 0.09) + fi * 1.4) * 0.045 * pow(uv.y, 1.7);
    float cx = STALK_X[i] + sway;
    float w = STALK_W[i];
    float dist = abs(uv.x - cx);

    if (dist < w) {
      // Cylindrical culm shading + distinct bright horizontal bamboo nodes
      float cyl = 1.0 - pow(dist / w, 1.8) * 0.45;
      float nodeBand = smoothstep(0.015, 0.003, abs(fract(uv.y * 4.5 + fi * 0.27) - 0.5));
      float stalkInk = STALK_DEPTH[i] * (cyl * 0.88 + nodeBand * 0.25);
      ink = max(ink, stalkInk);
    }

    // Pointed bamboo leaf clusters sprouting from nodes
    for (int n = 1; n <= 4; n++) {
      float ny = (float(n) - 0.5 + fract(fi * 0.27)) / 4.5;
      if (ny > 0.96) continue;
      float nodeX = STALK_X[i] + sin(t * (0.85 + fi * 0.09) + fi * 1.4) * 0.045 * pow(ny, 1.7);
      float dir = mod(float(n + i), 2.0) < 0.5 ? 1.0 : -1.0;
      for (int leaf = 0; leaf < 3; leaf++) {
        float fl = float(leaf);
        float angle = (0.35 + fl * 0.42 + sin(t * 1.8 + fi + fl) * 0.08);
        vec2 tip = vec2(nodeX + dir * cos(angle) * 0.095, ny + sin(angle) * 0.055 - fl * 0.015);
        float d = sdSegment(uv, vec2(nodeX, ny), tip);
        float taper = smoothstep(0.014, 0.001, d);
        if (taper > 0.01) {
          ink = max(ink, taper * STALK_DEPTH[i] * 0.85);
        }
      }
    }
  }

  // Pond reflection & raindrop ripples along the bottom edge
  if (uv.y < 0.14) {
    float ripple = sin(uv.x * 38.0 + t * 3.0) * sin(uv.y * 55.0 - t * 2.5);
    ink = max(ink, 0.26 + max(0.0, ripple) * 0.28);
  }

  return vec3(clamp(ink, 0.0, 1.0), red, gold);
}

// 3: Overhead Courtyard Koi Pond with Swimming Koi, Fins, Lotus Pads & Caustics
vec3 sceneKoiRipples(vec2 uv, float t, float intensity) {
  float ink = 0.0;
  float red = 0.0;
  float gold = 0.0;
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);

  // Soft water caustics & gentle current
  float caustic = fbm(vec2(uv.x * 7.0 + t * 0.18, uv.y * 7.0 - t * 0.14));
  float caustic2 = fbm(vec2(uv.x * 11.0 - t * 0.22, uv.y * 9.0 + t * 0.16));
  ink = max(ink, smoothstep(0.45, 0.85, caustic * caustic2 * 2.1) * 0.34);

  // Expanding concentric pond rings
  for (int r = 0; r < 3; r++) {
    float fr = float(r);
    vec2 rc = vec2(0.28 + fr * 0.24, 0.35 + mod(fr * 0.37, 0.4));
    float d = length((uv - rc) * vec2(aspect, 1.0));
    float rad = fract(t * (0.16 + intensity * 0.08) + fr * 0.33) * 0.72;
    float ring = exp(-pow((d - rad) * 38.0, 2.0)) * (1.0 - rad / 0.75);
    ink = max(ink, ring * 0.48);
  }

  // Two Lotus Pads with characteristic V-notch (top-left & bottom-right)
  for (int l = 0; l < 2; l++) {
    vec2 lc = l == 0 ? vec2(0.16, 0.76) : vec2(0.84, 0.24);
    float lr = l == 0 ? 0.15 : 0.13;
    vec2 dp = (uv - lc) * vec2(aspect, 1.0);
    float dist = length(dp);
    float ang = atan(dp.y, dp.x);
    float notch = smoothstep(0.18, 0.30, abs(ang - (l == 0 ? -0.7 : 2.3)));
    if (dist < lr && notch > 0.2) {
      float veins = 0.5 + 0.5 * cos(ang * 10.0);
      ink = max(ink, (0.48 + veins * 0.22) * smoothstep(lr, lr * 0.82, dist));
    }
  }

  // Graceful S-curved Kohaku Koi (vermilion & sumi markings) swimming figure-8
  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    float phaseOffset = fk * 3.14159;
    float speed = k == 0 ? 0.55 : 0.44;
    for (int seg = 0; seg < 14; seg++) {
      float fs = float(seg) / 13.0;
      float ph = t * speed + phaseOffset - fs * 0.78;
      vec2 pos = vec2(
        0.5 + cos(ph) * (k == 0 ? 0.31 : 0.24),
        0.5 + sin(ph * 2.0) * (k == 0 ? 0.24 : 0.29)
      );
      float bodyR = sin(fs * 3.14159) * 0.044 + (1.0 - fs) * 0.018;
      // Wide flowing tail fan at end
      if (seg >= 11) bodyR += (fs - 0.78) * 0.095;
      float d = length((uv - pos) * vec2(aspect, 1.0));
      if (d < bodyR) {
        float shade = smoothstep(bodyR, bodyR * 0.2, d);
        ink = max(ink, 0.62 + shade * 0.36);
        if (k == 0 && (seg < 5 || (seg >= 7 && seg <= 9))) {
          red = max(red, 0.88 * shade);
          gold = max(gold, 0.22 * shade);
        } else if (k == 1 && seg < 4) {
          gold = max(gold, 0.72 * shade);
        }
      }
    }
  }

  return vec3(clamp(ink, 0.0, 1.0), clamp(red, 0.0, 1.0), clamp(gold, 0.0, 1.0));
}

// 4: Temple Bronze Incense Censer & Turbulent Volumetric Smoke Plumes
vec3 sceneIncenseSmoke(vec2 uv, float t, float intensity) {
  float ink = 0.0;
  float red = 0.0;
  float gold = 0.0;
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);

  // Subtle wooden altar table line
  if (uv.y < 0.13) {
    ink = max(ink, 0.55 + 0.18 * fbm(vec2(uv.x * 24.0, uv.y * 8.0)));
  }

  // Sculpted 3-legged bronze censer (koro) at bottom center
  vec2 cp = (uv - vec2(0.5, 0.19)) * vec2(aspect, 1.0);
  float bowl = length(vec2(cp.x / 0.18, cp.y / 0.085));
  if (bowl < 1.0 && cp.y < 0.03) {
    float bronze = 0.82 + 0.16 * (1.0 - abs(cp.x) * 4.5);
    ink = max(ink, bronze);
  }
  // Censer rim & legs
  if (sdBox(cp - vec2(0.0, 0.025), vec2(0.17, 0.014)) < 0.0) ink = max(ink, 0.96);
  if (sdBox(cp - vec2(-0.10, -0.055), vec2(0.02, 0.03)) < 0.0) ink = max(ink, 0.92);
  if (sdBox(cp - vec2( 0.10, -0.055), vec2(0.02, 0.03)) < 0.0) ink = max(ink, 0.92);

  // Slanted incense stick + glowing vermilion/gold tip
  vec2 stickBase = vec2(0.50, 0.22);
  vec2 stickTip = vec2(0.53, 0.34);
  if (sdSegment(uv, stickBase, stickTip) < 0.005) {
    ink = max(ink, 0.95);
  }
  float tipDist = length((uv - stickTip) * vec2(aspect, 1.0));
  float ember = exp(-tipDist * 28.0) * (0.85 + 0.15 * sin(t * 6.0));
  red = max(red, ember * 1.1);
  gold = max(gold, exp(-tipDist * 45.0) * 1.2);
  ink = max(ink, ember * 0.95);

  // Rising turbulent multi-strand curling incense smoke plumes
  if (uv.y >= 0.32) {
    float rise = clamp((uv.y - 0.32) / 0.68, 0.0, 1.0);
    for (int s = 0; s < 3; s++) {
      float fs = float(s);
      float curl = fbm(vec2(uv.x * 3.8 + fs * 1.9, uv.y * 4.2 - t * (0.48 + intensity * 0.22)));
      float spineX = stickTip.x
        + sin(rise * (7.5 + fs * 2.4) - t * (1.35 + fs * 0.2) + fs * 1.7) * (0.04 + rise * 0.16)
        + (curl - 0.5) * (0.08 + rise * 0.24);
      float width = 0.012 + rise * (0.11 + fs * 0.03);
      float strand = exp(-pow((uv.x - spineX) / width, 2.0));
      float wisp = strand * (0.45 + 0.55 * curl) * (1.0 - rise * 0.58);
      ink = max(ink, wisp * (s == 0 ? 0.84 : 0.54));
    }
  }

  return vec3(clamp(ink, 0.0, 1.0), clamp(red, 0.0, 1.0), clamp(gold, 0.0, 1.0));
}

// 5: Edo Ink Storm — Towering Squall Clouds, Lightning & Shrine Torii Gate in Waves
vec3 sceneStormInk(vec2 uv, float t, float intensity) {
  float ink = 0.0;
  float red = 0.0;
  float gold = 0.0;

  // Periodic dramatic lightning flash
  float flashCycle = fract(t * (0.19 + intensity * 0.08));
  float flash = exp(-pow((flashCycle - 0.12) * 32.0, 2.0)) + 0.5 * exp(-pow((flashCycle - 0.17) * 45.0, 2.0));

  // Heavy billowing storm clouds across upper sky
  float cloud = fbm(vec2(uv.x * 3.4 + t * 0.25, uv.y * 4.5 + t * 0.05));
  float cloudMask = smoothstep(0.32, 0.92, uv.y) * smoothstep(0.32, 0.76, cloud);
  ink = max(ink, cloudMask * (0.86 - flash * 0.15));
  gold = max(gold, cloudMask * flash * 0.45);

  // Branching lightning bolt during flash
  if (flash > 0.08 && uv.y > 0.22) {
    float boltX = 0.72 + (fbm(vec2(uv.y * 9.0, floor(t * 2.0))) - 0.5) * 0.14;
    float d = abs(uv.x - boltX);
    float bolt = exp(-d * 90.0) * flash;
    gold = max(gold, bolt * 1.4);
    ink = max(ink, bolt * 0.98);
  }

  // Wind-whipped heavy diagonal rain sheets
  vec2 ruv = vec2(uv.x * 68.0 + uv.y * 28.0, uv.y * 12.0 + t * 14.0);
  float rnd = hash21(floor(ruv));
  if (rnd > 0.80) {
    float streak = smoothstep(0.22, 0.0, abs(fract(ruv.x) - 0.5));
    ink = max(ink, streak * 0.62);
  }

  // Iconic Vermilion Shrine Torii Gate standing firm in stormy sea (center-left)
  vec2 tc = vec2(0.36, 0.26);
  // Two slightly tapered vertical pillars (hashira)
  if (sdSegment(uv, tc + vec2(-0.085, -0.10), tc + vec2(-0.072, 0.34)) < 0.015) {
    ink = max(ink, 0.96);
    red = max(red, 0.72);
  }
  if (sdSegment(uv, tc + vec2(0.085, -0.10), tc + vec2(0.072, 0.34)) < 0.015) {
    ink = max(ink, 0.96);
    red = max(red, 0.72);
  }
  // Curved top lintel (kasagi) with upturned tips
  float kx = uv.x - tc.x;
  float kasagiY = tc.y + 0.34 + pow(abs(kx) / 0.14, 2.2) * 0.032;
  if (abs(kx) < 0.145 && uv.y >= kasagiY - 0.022 && uv.y <= kasagiY + 0.016) {
    ink = max(ink, 0.98);
    red = max(red, uv.y < kasagiY ? 0.78 : 0.15);
  }
  // Lower tie beam (nuki)
  if (abs(kx) < 0.115 && abs(uv.y - (tc.y + 0.25)) < 0.014) {
    ink = max(ink, 0.95);
    red = max(red, 0.78);
  }

  // Churning Ukiyo-e storm waves across bottom
  float wave1 = 0.22 + 0.06 * sin(uv.x * 11.0 - t * 2.8) + 0.03 * fbm(vec2(uv.x * 9.0 + t, 1.0));
  float wave2 = 0.14 + 0.05 * cos(uv.x * 15.0 + t * 3.4);
  if (uv.y < wave1) {
    float crest = smoothstep(0.022, 0.0, abs(uv.y - wave1));
    ink = max(ink, 0.68 + 0.24 * fbm(vec2(uv.x * 16.0 - t * 2.0, uv.y * 18.0)));
    gold = max(gold, crest * 0.45);
  }
  if (uv.y < wave2) {
    ink = max(ink, 0.90);
  }

  return vec3(clamp(ink, 0.0, 1.0), clamp(red, 0.0, 1.0), clamp(gold, 0.0, 1.0));
}

vec3 sampleScene(vec2 uv) {
  if (u_scene == 0) return sceneMistMountains(uv, u_time, u_intensity);
  if (u_scene == 1) return sceneTempleLantern(uv, u_time, u_intensity);
  if (u_scene == 2) return sceneBambooRain(uv, u_time, u_intensity);
  if (u_scene == 3) return sceneKoiRipples(uv, u_time, u_intensity);
  if (u_scene == 4) return sceneIncenseSmoke(uv, u_time, u_intensity);
  return sceneStormInk(uv, u_time, u_intensity);
}

void main() {
  vec2 cellPos = v_uv * u_grid;
  vec2 cellId = floor(cellPos);
  vec2 localUv = fract(cellPos);

  // 2x2 supersample inside each character cell for razor-sharp diagonal silhouettes
  vec2 invGrid = 1.0 / u_grid;
  vec2 baseUv = (cellId + 0.5) * invGrid;
  vec2 off = invGrid * 0.24;
  vec3 s = (
    sampleScene(baseUv + vec2(-off.x, -off.y)) +
    sampleScene(baseUv + vec2( off.x, -off.y)) +
    sampleScene(baseUv + vec2(-off.x,  off.y)) +
    sampleScene(baseUv + vec2( off.x,  off.y))
  ) * 0.25;

  float density = pow(clamp(s.x, 0.0, 1.0), 0.92);
  float redW = clamp(s.y, 0.0, 1.0);
  float goldW = clamp(s.z, 0.0, 1.0);

  // Quantize optical density into our 64-glyph monospace ASCII atlas
  float glyphIdx = floor(density * (u_glyphCount - 1.0) + 0.5);
  float atlasU = (glyphIdx + localUv.x) / u_glyphCount;
  float atlasV = 1.0 - localUv.y;
  float glyphMask = texture(u_atlas, vec2(atlasU, atlasV)).a;

  // Tonal Sumi-e ink color ramp (MistWash -> MediumInk -> DeepSumi -> Vermilion/Gold accents)
  vec3 inkColor = mix(u_inkMist, u_inkMid, smoothstep(0.15, 0.55, density));
  inkColor = mix(inkColor, u_inkDeep, smoothstep(0.55, 0.92, density));
  inkColor = mix(inkColor, u_vermilion, redW * 0.88);
  inkColor = mix(inkColor, u_gold, goldW * 0.92);

  // Subtle paper wash tint behind dense strokes so silhouettes feel deeply painted
  float washAlpha = density * (u_isDark > 0.5 ? 0.22 : 0.12);
  vec3 bgWithWash = mix(u_paper, inkColor, washAlpha);
  vec3 finalColor = mix(bgWithWash, inkColor, glyphMask * smoothstep(0.03, 0.16, density));

  // Soft warm glow on dark themes for lantern/moon/ember accents
  if (u_isDark > 0.5) {
    finalColor += u_gold * (goldW * 0.16) + u_vermilion * (redW * 0.10);
  }

  outColor = vec4(finalColor, 1.0);
}
`;

function hexToRgb01(hex: string): [number, number, number] {
  const cleaned = hex.replace('#', '');
  if (cleaned.length !== 6) return [0.1, 0.1, 0.1];
  const r = Number.parseInt(cleaned.slice(0, 2), 16) / 255;
  const g = Number.parseInt(cleaned.slice(2, 4), 16) / 255;
  const b = Number.parseInt(cleaned.slice(4, 6), 16) / 255;
  return [r, g, b];
}

function buildAsciiAtlasCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cellW = 16;
  const cellH = 24;
  const canvas = document.createElement('canvas');
  canvas.width = ASCII_RAMP.length * cellW;
  canvas.height = cellH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 18px "Cascadia Mono", "JetBrains Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < ASCII_RAMP.length; i++) {
    ctx.fillText(ASCII_RAMP[i], i * cellW + cellW * 0.5, cellH * 0.54);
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

export interface GpuAsciiRenderer {
  render: (
    scene: SumiSceneKind,
    palette: ThemePalette,
    timeSeconds: number,
    intensity: number,
    densityScale?: number,
  ) => void;
  dispose: () => void;
}

/**
 * Creates a live 60fps WebGL2 high-render Sumi-e ASCII shader renderer bound to `canvas`.
 * Returns `null` cleanly in environments without WebGL2 (e.g. jsdom unit tests).
 */
export function createGpuAsciiRenderer(canvas: HTMLCanvasElement): GpuAsciiRenderer | null {
  let gl: WebGL2RenderingContext | null = null;
  try {
    gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
  } catch {
    gl = null;
  }
  if (!gl) return null;

  const atlasCanvas = buildAsciiAtlasCanvas();
  if (!atlasCanvas) return null;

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
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlasCanvas);

  const loc = {
    atlas: gl.getUniformLocation(program, 'u_atlas'),
    resolution: gl.getUniformLocation(program, 'u_resolution'),
    grid: gl.getUniformLocation(program, 'u_grid'),
    time: gl.getUniformLocation(program, 'u_time'),
    intensity: gl.getUniformLocation(program, 'u_intensity'),
    scene: gl.getUniformLocation(program, 'u_scene'),
    glyphCount: gl.getUniformLocation(program, 'u_glyphCount'),
    paper: gl.getUniformLocation(program, 'u_paper'),
    inkMist: gl.getUniformLocation(program, 'u_inkMist'),
    inkMid: gl.getUniformLocation(program, 'u_inkMid'),
    inkDeep: gl.getUniformLocation(program, 'u_inkDeep'),
    vermilion: gl.getUniformLocation(program, 'u_vermilion'),
    gold: gl.getUniformLocation(program, 'u_gold'),
    isDark: gl.getUniformLocation(program, 'u_isDark'),
  };

  const ctx = gl;

  return {
    render(scene, palette, timeSeconds, intensity, densityScale = 1.0) {
      const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
      const rect = canvas.getBoundingClientRect();
      const cssW = rect.width > 16 ? rect.width : 480;
      const cssH = rect.height > 16 ? rect.height : 220;
      const pw = Math.max(2, Math.round(cssW * dpr));
      const ph = Math.max(2, Math.round(cssH * dpr));

      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }

      // Ultra-high-render micro-ASCII density: ~3.2px wide x 5.4px tall per glyph!
      const cellPxW = Math.max(2.6, 3.3 / Math.max(0.5, densityScale));
      const cellPxH = cellPxW * 1.68;
      const cols = Math.max(96, Math.min(260, Math.round(cssW / cellPxW)));
      const rows = Math.max(32, Math.min(110, Math.round(cssH / cellPxH)));

      ctx.viewport(0, 0, pw, ph);
      ctx.useProgram(program);
      ctx.bindVertexArray(vao);
      ctx.activeTexture(ctx.TEXTURE0);
      ctx.bindTexture(ctx.TEXTURE_2D, texture);

      ctx.uniform1i(loc.atlas, 0);
      ctx.uniform2f(loc.resolution, cssW, cssH);
      ctx.uniform2f(loc.grid, cols, rows);
      ctx.uniform1f(loc.time, timeSeconds);
      ctx.uniform1f(loc.intensity, Math.max(0.15, Math.min(1.0, intensity)));
      ctx.uniform1i(loc.scene, SCENE_INDEX[scene]);
      ctx.uniform1f(loc.glyphCount, ASCII_RAMP.length);

      const paper = hexToRgb01(palette.paperBase);
      const mist = hexToRgb01(palette.inkMist);
      const mid = hexToRgb01(palette.inkMuted);
      const deep = hexToRgb01(palette.inkPrimary);
      const vermilion = hexToRgb01(palette.vermilion);
      const gold = hexToRgb01(palette.emberGold);

      ctx.uniform3f(loc.paper, paper[0], paper[1], paper[2]);
      ctx.uniform3f(loc.inkMist, mist[0], mist[1], mist[2]);
      ctx.uniform3f(loc.inkMid, mid[0], mid[1], mid[2]);
      ctx.uniform3f(loc.inkDeep, deep[0], deep[1], deep[2]);
      ctx.uniform3f(loc.vermilion, vermilion[0], vermilion[1], vermilion[2]);
      ctx.uniform3f(loc.gold, gold[0], gold[1], gold[2]);
      ctx.uniform1f(loc.isDark, palette.isDark ? 1.0 : 0.0);

      ctx.drawArrays(ctx.TRIANGLES, 0, 3);
    },

    dispose() {
      ctx.deleteTexture(texture);
      ctx.deleteVertexArray(vao);
      ctx.deleteProgram(program);
      ctx.deleteShader(vs);
      ctx.deleteShader(fs);
    },
  };
}
