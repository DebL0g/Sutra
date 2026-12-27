//! Procedural living Sumi-e ASCII scene & Impermanence ("Let Go") burn ritual engine.
//!
//! Generates deterministic, GPU-friendly character grids with semantic ink-wash layers
//! so both the Windows (`WebGL2`/Canvas) and Android (Flutter Impeller) clients render
//! identical Edo/ancient-Chinese atmospheric illustrations at 60–120fps.

use crate::model::SumiSceneKind;
use serde::{Deserialize, Serialize};
use std::f32::consts::TAU;

/// Semantic ink layer per cell so themes can colorize paper, mist, sumi ink, and vermilion accents.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum InkLayer {
    /// Blank Washi/Obsidian paper.
    Paper,
    /// Soft diluted grey ink wash (mist, distant ripples, fading ash).
    MistWash,
    /// Medium brush stroke (midground bamboo, rain streaks, waves).
    MediumInk,
    /// Deep charcoal Sumi ink (foreground peaks, lantern frame, censer).
    DeepSumi,
    /// Vermilion Hanko / lantern ember accent (`#b5322a`).
    VermilionAccent,
    /// Warm gold candlelight / ember spark (`#d4a259`).
    EmberGold,
}

/// One deterministic animation frame produced by the Sumi-e ASCII engine.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AsciiSceneFrame {
    pub width: usize,
    pub height: usize,
    pub lines: Vec<String>,
    /// Row-major semantic ink layer (`len == width * height`).
    pub layers: Vec<InkLayer>,
}

impl AsciiSceneFrame {
    /// Joins rows into a newline-separated string for previews or text export.
    #[must_use]
    pub fn as_text(&self) -> String {
        self.lines.join("\n")
    }
}

struct Canvas {
    w: usize,
    h: usize,
    chars: Vec<char>,
    layers: Vec<InkLayer>,
}

impl Canvas {
    fn new(w: usize, h: usize) -> Self {
        let len = w * h;
        Self {
            w,
            h,
            chars: vec![' '; len],
            layers: vec![InkLayer::Paper; len],
        }
    }

    fn plot(&mut self, x: isize, y: isize, ch: char, layer: InkLayer) {
        if x < 0 || y < 0 {
            return;
        }
        let Ok(ux) = usize::try_from(x) else { return };
        let Ok(uy) = usize::try_from(y) else { return };
        if ux < self.w && uy < self.h {
            let idx = uy * self.w + ux;
            self.chars[idx] = ch;
            self.layers[idx] = layer;
        }
    }

    fn into_frame(self) -> AsciiSceneFrame {
        let mut lines = Vec::with_capacity(self.h);
        for row in self.chars.chunks(self.w.max(1)) {
            lines.push(row.iter().collect());
        }
        AsciiSceneFrame {
            width: self.w,
            height: self.h,
            lines,
            layers: self.layers,
        }
    }
}

/// Renders one deterministic frame of a living Sumi-e ASCII scene.
#[must_use]
#[allow(clippy::cast_precision_loss)]
pub fn render_scene_frame(
    scene: SumiSceneKind,
    width: usize,
    height: usize,
    frame: u64,
    intensity: f32,
) -> AsciiSceneFrame {
    let w = width.clamp(12, 160);
    let h = height.clamp(6, 64);
    let clamped_intensity = if intensity.is_finite() {
        intensity.clamp(0.15, 1.0)
    } else {
        0.5
    };
    let t = (frame % 10_000) as f32 * (0.06 + clamped_intensity * 0.05);

    let mut canvas = Canvas::new(w, h);
    match scene {
        SumiSceneKind::MistMountains => draw_mist_mountains(&mut canvas, t, clamped_intensity),
        SumiSceneKind::BambooRain => draw_bamboo_rain(&mut canvas, t, frame, clamped_intensity),
        SumiSceneKind::TempleLantern => draw_temple_lantern(&mut canvas, t, clamped_intensity),
        SumiSceneKind::KoiRipples => draw_koi_ripples(&mut canvas, t, clamped_intensity),
        SumiSceneKind::IncenseSmoke => draw_incense_smoke(&mut canvas, t, clamped_intensity),
        SumiSceneKind::StormInk => draw_storm_ink(&mut canvas, t, frame, clamped_intensity),
    }

    canvas.into_frame()
}

/// Renders one frame of the Impermanence ("Let Go") burn ritual (`progress` in `0.0..=1.0`).
#[must_use]
#[allow(
    clippy::cast_possible_truncation,
    clippy::cast_possible_wrap,
    clippy::cast_precision_loss,
    clippy::cast_sign_loss
)]
pub fn render_burn_frame(width: usize, height: usize, progress: f32, seed: u64) -> AsciiSceneFrame {
    let w = width.clamp(12, 160);
    let h = height.clamp(6, 64);
    let p = if progress.is_finite() {
        progress.clamp(0.0, 1.0)
    } else {
        0.0
    };
    let mut canvas = Canvas::new(w, h);

    // Burn front rises organically from bottom-right corner across the page.
    for y in 0..h {
        let ny = y as f32 / (h.saturating_sub(1).max(1)) as f32;
        for x in 0..w {
            let nx = x as f32 / (w.saturating_sub(1).max(1)) as f32;
            let wave = ((nx * 9.0 + p * 6.0).sin() * 0.06) + ((ny * 7.0 - p * 4.0).cos() * 0.05);
            let dist_from_corner = ((1.0 - nx) * 0.45 + (1.0 - ny) * 0.55 + wave).clamp(0.0, 1.2);
            let front = p * 1.25;
            let delta = front - dist_from_corner;

            let hash = fast_hash(x as u64, y as u64, seed.wrapping_add((p * 60.0) as u64));
            if delta > 0.14 {
                // Rising incense ash sparks drifting upward behind the burn line.
                if hash % 29 == 0 && p < 0.96 {
                    let ash = if hash % 2 == 0 { '.' } else { '`' };
                    canvas.plot(x as isize, y as isize, ash, InkLayer::MistWash);
                }
            } else if delta > 0.06 {
                let ch = match hash % 4 {
                    0 => '#',
                    1 => '%',
                    2 => '*',
                    _ => '~',
                };
                canvas.plot(x as isize, y as isize, ch, InkLayer::DeepSumi);
            } else if delta > 0.015 {
                let ch = match hash % 3 {
                    0 => '*',
                    1 => '^',
                    _ => '+',
                };
                canvas.plot(x as isize, y as isize, ch, InkLayer::VermilionAccent);
            } else if delta > -0.025 {
                let ch = if hash % 2 == 0 { '`' } else { '\'' };
                canvas.plot(x as isize, y as isize, ch, InkLayer::EmberGold);
            }
        }
    }

    canvas.into_frame()
}

#[allow(
    clippy::cast_possible_truncation,
    clippy::cast_possible_wrap,
    clippy::cast_precision_loss
)]
fn draw_mist_mountains(canvas: &mut Canvas, t: f32, intensity: f32) {
    let w = canvas.w;
    let h = canvas.h;

    // Quiet moon in upper right sky.
    let moon_x = (w as f32 * 0.82) as isize;
    let moon_y = (h as f32 * 0.22) as isize;
    canvas.plot(moon_x, moon_y, 'O', InkLayer::EmberGold);
    canvas.plot(moon_x - 1, moon_y, '(', InkLayer::MistWash);
    canvas.plot(moon_x + 1, moon_y, ')', InkLayer::MistWash);

    // Distant ridge (MistWash), mid ridge (MediumInk), foreground peak (DeepSumi).
    for x in 0..w {
        let nx = x as f32 / w as f32;
        let far_h = ((nx * 7.5 + 0.6).sin() * 0.22 + (nx * 14.0).cos() * 0.08 + 0.56) * h as f32;
        let mid_h = ((nx * 5.2 + 2.1).sin() * 0.24 + (nx * 11.0).sin() * 0.07 + 0.66) * h as f32;
        let near_h = ((nx * 3.8 + 4.0).sin() * 0.20 + 0.78) * h as f32;

        let far_y = (far_h as isize).clamp(1, h as isize - 1);
        let mid_y = (mid_h as isize).clamp(1, h as isize - 1);
        let near_y = (near_h as isize).clamp(1, h as isize - 1);

        for y in far_y..(h as isize) {
            let ch = if y == far_y { '^' } else { ':' };
            canvas.plot(x as isize, y, ch, InkLayer::MistWash);
        }
        for y in mid_y..(h as isize) {
            let ch = if y == mid_y { '/' } else { ';' };
            canvas.plot(x as isize, y, ch, InkLayer::MediumInk);
        }
        for y in near_y..(h as isize) {
            let ch = if y == near_y { '#' } else { '@' };
            canvas.plot(x as isize, y, ch, InkLayer::DeepSumi);
        }

        // Drifting Shan-shui mist ribbon weaving across the valley.
        let mist_y = ((h as f32 * 0.68) + (nx * TAU + t * 0.7).sin() * 1.3) as isize;
        let mist_phase = ((x as f32 * 0.35 - t * 1.4).sin() + 1.0) * 0.5;
        if mist_phase > (0.55 - intensity * 0.2) {
            let ch = if mist_phase > 0.8 { '~' } else { '-' };
            canvas.plot(x as isize, mist_y, ch, InkLayer::MistWash);
        }
    }
}

#[allow(
    clippy::cast_possible_truncation,
    clippy::cast_possible_wrap,
    clippy::cast_precision_loss,
    clippy::cast_sign_loss
)]
fn draw_bamboo_rain(canvas: &mut Canvas, t: f32, frame: u64, intensity: f32) {
    let w = canvas.w;
    let h = canvas.h;

    // Falling diagonal ink rain streaks.
    let density = (6.0 - intensity * 3.0).round().max(2.0) as u64;
    for y in 0..h {
        for x in 0..w {
            let sx = (x as u64).wrapping_add(frame / 2);
            let sy = (y as u64).wrapping_sub(frame);
            let hval = fast_hash(sx, sy, 91);
            if hval % (density * 7) == 0 {
                let layer = if hval % 2 == 0 {
                    InkLayer::MistWash
                } else {
                    InkLayer::MediumInk
                };
                canvas.plot(x as isize, y as isize, '/', layer);
            }
        }
    }

    // Three gently swaying bamboo stalks on the right & left margins.
    let stalk_anchors = [0.16_f32, 0.25, 0.84];
    for (idx, anchor) in stalk_anchors.iter().enumerate() {
        let base_x = *anchor * w as f32;
        let phase = idx as f32 * 1.4;
        for y in 0..h {
            let height_ratio = 1.0 - (y as f32 / h as f32);
            let sway = (t * 0.9 + phase).sin() * height_ratio * height_ratio * 2.2;
            let sx = (base_x + sway).round() as isize;
            let ch = if y % 3 == 0 { '+' } else { '|' };
            canvas.plot(sx, y as isize, ch, InkLayer::DeepSumi);

            if y % 3 == 1 && y < h.saturating_sub(1) {
                let leaf_dir: isize = if (y + idx) % 2 == 0 { 1 } else { -1 };
                let leaf_ch = if leaf_dir > 0 { '>' } else { '<' };
                canvas.plot(sx + leaf_dir, y as isize, '-', InkLayer::MediumInk);
                canvas.plot(sx + leaf_dir * 2, y as isize, leaf_ch, InkLayer::MediumInk);
            }
        }
    }

    // Ground water ripples along bottom edge.
    let bottom = (h.saturating_sub(1)) as isize;
    for x in 0..w {
        if ((x as u64).wrapping_add(frame) % 7) < 2 {
            canvas.plot(x as isize, bottom, '~', InkLayer::MistWash);
        }
    }
}

#[allow(
    clippy::cast_possible_truncation,
    clippy::cast_possible_wrap,
    clippy::cast_precision_loss,
    clippy::cast_sign_loss
)]
fn draw_temple_lantern(canvas: &mut Canvas, t: f32, intensity: f32) {
    let w = canvas.w;
    let h = canvas.h;
    let sway = (t * 0.8).sin() * 1.5;
    let cx = ((w as f32 * 0.5) + sway).round() as isize;
    let cy = (h as f32 * 0.48).round() as isize;

    // Hanging cord from top eaves.
    for y in 0..(cy.saturating_sub(2)) {
        canvas.plot(cx, y, '|', InkLayer::DeepSumi);
    }

    // Wooden lantern cap & base.
    for dx in -2..=2 {
        canvas.plot(cx + dx, cy - 2, '=', InkLayer::DeepSumi);
        canvas.plot(cx + dx, cy + 2, '=', InkLayer::DeepSumi);
    }
    canvas.plot(cx, cy + 3, '|', InkLayer::VermilionAccent);

    // Paper body & flickering candle core.
    let flicker = (t * 3.1).sin() > -0.2;
    for dy in -1..=1 {
        canvas.plot(cx - 2, cy + dy, '(', InkLayer::DeepSumi);
        canvas.plot(cx + 2, cy + dy, ')', InkLayer::DeepSumi);
        canvas.plot(cx - 1, cy + dy, ':', InkLayer::VermilionAccent);
        canvas.plot(cx + 1, cy + dy, ':', InkLayer::VermilionAccent);
    }
    canvas.plot(cx, cy, if flicker { '*' } else { '+' }, InkLayer::EmberGold);
    canvas.plot(cx, cy - 1, '^', InkLayer::VermilionAccent);
    canvas.plot(cx, cy + 1, 'v', InkLayer::VermilionAccent);

    // Warm radial glow halo & drifting fireflies.
    let firefly_count = (4.0 + intensity * 6.0) as usize;
    for i in 0..firefly_count {
        let fi = i as f32;
        let fx = (w as f32 * 0.5) + (t * (0.45 + fi * 0.07) + fi * 2.1).cos() * (w as f32 * 0.36);
        let fy = (h as f32 * 0.52) + (t * (0.62 + fi * 0.05) + fi * 1.7).sin() * (h as f32 * 0.34);
        let bright = (t * 2.0 + fi).sin() > 0.1;
        canvas.plot(
            fx.round() as isize,
            fy.round() as isize,
            if bright { '*' } else { '.' },
            if bright {
                InkLayer::EmberGold
            } else {
                InkLayer::MistWash
            },
        );
    }
}

#[allow(
    clippy::cast_possible_truncation,
    clippy::cast_possible_wrap,
    clippy::cast_precision_loss
)]
fn draw_koi_ripples(canvas: &mut Canvas, t: f32, intensity: f32) {
    let w = canvas.w;
    let h = canvas.h;

    // Expanding concentric pond ripples.
    let cx = w as f32 * 0.5;
    let cy = h as f32 * 0.52;
    let radius = (t * (1.8 + intensity)) % (w as f32 * 0.45).max(4.0);

    for y in 0..h {
        for x in 0..w {
            let dx = (x as f32 - cx) * 0.55;
            let dy = y as f32 - cy;
            let dist = (dx * dx + dy * dy).sqrt();
            if (dist - radius).abs() < 0.65 || (dist - (radius * 0.55)).abs() < 0.5 {
                let ch = if (x + y) % 2 == 0 { '~' } else { '.' };
                canvas.plot(x as isize, y as isize, ch, InkLayer::MistWash);
            }
        }
    }

    // Gliding koi silhouette along a gentle figure-eight curve.
    for seg in 0..5 {
        let phase = t * 0.7 - seg as f32 * 0.22;
        let kx = cx + phase.cos() * (w as f32 * 0.28);
        let ky = cy + (phase * 2.0).sin() * (h as f32 * 0.22);
        let (ch, layer) = match seg {
            0 => ('@', InkLayer::VermilionAccent),
            1 => ('O', InkLayer::VermilionAccent),
            2 => ('o', InkLayer::DeepSumi),
            3 => ('~', InkLayer::MediumInk),
            _ => ('-', InkLayer::MistWash),
        };
        canvas.plot(kx.round() as isize, ky.round() as isize, ch, layer);
    }
}

#[allow(
    clippy::cast_possible_truncation,
    clippy::cast_possible_wrap,
    clippy::cast_precision_loss
)]
fn draw_incense_smoke(canvas: &mut Canvas, t: f32, intensity: f32) {
    let w = canvas.w;
    let h = canvas.h;
    let cx = (w / 2) as isize;
    let base_y = (h.saturating_sub(1)) as isize;

    // Bronze censer dish at bottom center.
    for dx in -3_isize..=3 {
        let ch = if dx.abs() == 3 { '_' } else { '=' };
        canvas.plot(cx + dx, base_y, ch, InkLayer::DeepSumi);
    }
    if base_y > 0 {
        canvas.plot(cx, base_y - 1, '*', InkLayer::VermilionAccent);
    }

    // Rising curling incense smoke ribbon dissolving upward.
    for y in 0..(h.saturating_sub(2)) {
        let rise = (h.saturating_sub(2) - y) as f32;
        let drift = (rise * 0.48 - t * 1.1).sin() * (1.2 + rise * 0.16 * intensity);
        let sx = cx + drift.round() as isize;
        let (ch, layer) = if y < h / 3 {
            ('.', InkLayer::MistWash)
        } else if y < (h * 2) / 3 {
            ('~', InkLayer::MistWash)
        } else {
            ('S', InkLayer::MediumInk)
        };
        canvas.plot(sx, y as isize, ch, layer);
        if y < (h * 2) / 3 {
            canvas.plot(sx + 1, y as isize, '\'', InkLayer::MistWash);
        }
    }
}

#[allow(
    clippy::cast_possible_truncation,
    clippy::cast_possible_wrap,
    clippy::cast_precision_loss,
    clippy::cast_sign_loss
)]
fn draw_storm_ink(canvas: &mut Canvas, t: f32, frame: u64, intensity: f32) {
    let w = canvas.w;
    let h = canvas.h;

    // Heavy rolling ink squall clouds across upper rows.
    for y in 0..(h / 3).max(2) {
        for x in 0..w {
            let wave = ((x as f32 * 0.25 + t * 1.3).sin() + (y as f32 * 0.9).cos()) * 0.5;
            if wave > -0.15 {
                let (ch, layer) = if wave > 0.45 {
                    ('#', InkLayer::DeepSumi)
                } else {
                    ('=', InkLayer::MediumInk)
                };
                canvas.plot(x as isize, y as isize, ch, layer);
            }
        }
    }

    // Wind-driven diagonal rain squall.
    let stride = (5.0 - intensity * 2.5).round().max(2.0) as u64;
    for y in (h / 3)..h {
        for x in 0..w {
            let hval = fast_hash(
                (x as u64).wrapping_add(frame.wrapping_mul(2)),
                (y as u64).wrapping_sub(frame),
                313,
            );
            if hval % (stride * 4) == 0 {
                canvas.plot(x as isize, y as isize, '/', InkLayer::MediumInk);
            }
        }
    }

    // Periodic lightning crack.
    if frame % 19 == 0 {
        let mut bx = (w as isize * 2) / 3;
        for y in (h / 4)..h.saturating_sub(1) {
            canvas.plot(bx, y as isize, '/', InkLayer::EmberGold);
            bx += if y % 2 == 0 { -1 } else { 1 };
        }
    }
}

const fn fast_hash(a: u64, b: u64, seed: u64) -> u64 {
    let mut x =
        a.wrapping_mul(0x9E37_79B9_7F4A_7C15) ^ b.wrapping_mul(0xBF58_476D_1CE4_E5B9) ^ seed;
    x = (x ^ (x >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
    x = (x ^ (x >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
    x ^ (x >> 31)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn all_six_sumi_scenes_are_deterministic_animated_and_dimension_exact() {
        let scenes = [
            SumiSceneKind::MistMountains,
            SumiSceneKind::BambooRain,
            SumiSceneKind::TempleLantern,
            SumiSceneKind::KoiRipples,
            SumiSceneKind::IncenseSmoke,
            SumiSceneKind::StormInk,
        ];

        for scene in scenes {
            let f0 = render_scene_frame(scene, 48, 12, 0, 0.75);
            let f0_again = render_scene_frame(scene, 48, 12, 0, 0.75);
            let f8 = render_scene_frame(scene, 48, 12, 8, 0.75);

            assert_eq!(f0, f0_again, "scene {scene:?} must be deterministic");
            assert_eq!(f0.width, 48);
            assert_eq!(f0.height, 12);
            assert_eq!(f0.lines.len(), 12);
            assert_eq!(f0.layers.len(), 48 * 12);
            for line in &f0.lines {
                assert_eq!(line.chars().count(), 48);
            }
            assert_ne!(
                f0.lines, f8.lines,
                "scene {scene:?} should visibly animate across frames"
            );
        }
    }

    #[test]
    fn clamps_extreme_dimensions_without_panicking() {
        let tiny = render_scene_frame(SumiSceneKind::TempleLantern, 0, 0, 3, 2.0);
        assert_eq!(tiny.width, 12);
        assert_eq!(tiny.height, 6);

        let huge = render_scene_frame(SumiSceneKind::MistMountains, 999, 999, 5, -1.0);
        assert_eq!(huge.width, 160);
        assert_eq!(huge.height, 64);
    }

    #[test]
    fn burn_ritual_progresses_from_untouched_to_ember_front_to_ash() {
        let start = render_burn_frame(40, 12, 0.0, 42);
        let mid = render_burn_frame(40, 12, 0.5, 42);
        let end = render_burn_frame(40, 12, 1.0, 42);

        let mid_has_ember = mid
            .layers
            .iter()
            .any(|l| matches!(l, InkLayer::VermilionAccent | InkLayer::EmberGold));
        assert!(
            mid_has_ember,
            "mid-burn frame must show glowing ember front"
        );
        assert_ne!(start.lines, mid.lines);
        assert_ne!(mid.lines, end.lines);
    }
}
