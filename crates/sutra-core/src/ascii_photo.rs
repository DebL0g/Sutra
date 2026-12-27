//! Photo-to-high-render Sumi-e ASCII engine for SUTRA Polaroids.
//!
//! Converts raw RGBA buffers or encoded PNG/JPEG/WebP photos into crisp,
//! aspect-corrected Sumi-ink character art with Sobel brush-edge enhancement
//! and multiple dithering/Braille rendering styles.

use crate::{SutraError, SutraResult};
use image::imageops::FilterType;
use serde::{Deserialize, Serialize};

/// High-detail ASCII ramp ordered from light paper (` `) to deep sumi ink (`@`).
const SUMI_DENSE_RAMP: &[u8] =
    b" .'`^\",:;Il!i><~+_-?][}{1)(|\\/*tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";

/// Woodblock 5-level ink ramp for crisp Edo print contrast.
const WOODBLOCK_RAMP: &[u8] = b" .:+#@";

/// Artistic rendering modes for converting photos into Sumi-ink Polaroids.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AsciiPhotoStyle {
    /// Smooth 70-level dense monospace ink ramp.
    SumiInkDense,
    /// Atkinson error-diffusion dithering (crisp Edo woodblock print aesthetic).
    WoodblockAtkinson,
    /// Floyd-Steinberg error-diffusion ink wash.
    FloydSteinbergInk,
    /// 2x4 Unicode Braille sub-pixel rendering (8x spatial density per cell).
    BrailleUltra,
}

/// Tuning parameters for Photo-to-ASCII conversion.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct AsciiPhotoOptions {
    /// Target character columns (`8..=240`).
    pub width: u32,
    pub style: AsciiPhotoStyle,
    /// Contrast multiplier (`0.25..=3.0`, default `1.15`).
    pub contrast: f32,
    /// Brightness bias (`-0.5..=0.5`, default `0.0`).
    pub brightness: f32,
    /// Sobel edge-detection brush boost (`0.0..=1.0`, default `0.25`).
    pub edge_boost: f32,
    /// Invert luminance (set `true` for light-ink-on-dark Midnight Obsidian pages).
    pub invert: bool,
    /// Character cell height-to-width aspect ratio (typically ~`2.0` for monospace fonts).
    pub char_aspect: f32,
}

impl Default for AsciiPhotoOptions {
    fn default() -> Self {
        Self {
            width: 64,
            style: AsciiPhotoStyle::BrailleUltra,
            contrast: 1.15,
            brightness: 0.0,
            edge_boost: 0.25,
            invert: false,
            char_aspect: 2.0,
        }
    }
}

/// Rendered high-resolution ASCII Polaroid with per-cell ink opacity levels (`0..=255`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AsciiPhotoRender {
    pub width: u32,
    pub height: u32,
    pub style: AsciiPhotoStyle,
    pub lines: Vec<String>,
    /// Row-major ink density (`0` = untouched paper, `255` = deepest sumi ink) for GPU wash shading.
    pub ink_levels: Vec<u8>,
}

impl AsciiPhotoRender {
    /// Joins all rendered lines into a single newline-delimited string.
    #[must_use]
    pub fn as_text(&self) -> String {
        self.lines.join("\n")
    }
}

const MAX_ENCODED_IMAGE_BYTES: usize = 20 * 1024 * 1024;
const MAX_DECODED_IMAGE_DIM: u32 = 8_192;
const MAX_DECODED_IMAGE_ALLOC_BYTES: u64 = 64 * 1024 * 1024;

/// Decodes an encoded image (PNG, JPEG, or WebP) and converts it into high-render ASCII art.
pub fn render_encoded_image(
    bytes: &[u8],
    options: AsciiPhotoOptions,
) -> SutraResult<AsciiPhotoRender> {
    validate_options(options)?;
    if bytes.len() > MAX_ENCODED_IMAGE_BYTES {
        return Err(SutraError::Validation(format!(
            "encoded image exceeds maximum allowed size of {MAX_ENCODED_IMAGE_BYTES} bytes"
        )));
    }
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(MAX_DECODED_IMAGE_DIM);
    limits.max_image_height = Some(MAX_DECODED_IMAGE_DIM);
    limits.max_alloc = Some(MAX_DECODED_IMAGE_ALLOC_BYTES);

    let mut reader = image::ImageReader::new(std::io::Cursor::new(bytes))
        .with_guessed_format()
        .map_err(|err| SutraError::Validation(format!("failed to read image format: {err}")))?;
    reader.limits(limits);

    let decoded = reader
        .decode()
        .map_err(|err| SutraError::Validation(format!("unsupported or invalid image: {err}")))?;
    let rgba = decoded.to_rgba8();
    Ok(render_rgba_image_ref(&rgba, options))
}

/// Converts a raw RGBA8 pixel buffer (`len == width * height * 4`) into high-render ASCII art.
pub fn render_rgba_image(
    src_width: u32,
    src_height: u32,
    rgba: &[u8],
    options: AsciiPhotoOptions,
) -> SutraResult<AsciiPhotoRender> {
    validate_options(options)?;
    if src_width == 0 || src_height == 0 {
        return Err(SutraError::Validation(
            "source image dimensions must be greater than zero".to_string(),
        ));
    }
    if src_width > MAX_DECODED_IMAGE_DIM || src_height > MAX_DECODED_IMAGE_DIM {
        return Err(SutraError::Validation(format!(
            "source image dimensions exceed {MAX_DECODED_IMAGE_DIM}x{MAX_DECODED_IMAGE_DIM}"
        )));
    }
    let expected_len = usize::try_from(src_width)
        .ok()
        .and_then(|w| {
            usize::try_from(src_height)
                .ok()
                .and_then(|h| w.checked_mul(h))
        })
        .and_then(|px| px.checked_mul(4))
        .ok_or_else(|| SutraError::Validation("image dimensions overflow".to_string()))?;
    if rgba.len() != expected_len {
        return Err(SutraError::Validation(format!(
            "RGBA buffer length mismatch: expected {expected_len}, got {}",
            rgba.len()
        )));
    }

    let img = image::RgbaImage::from_raw(src_width, src_height, rgba.to_vec())
        .ok_or_else(|| SutraError::Validation("failed to construct RGBA image".to_string()))?;
    Ok(render_rgba_image_ref(&img, options))
}

fn render_rgba_image_ref(img: &image::RgbaImage, options: AsciiPhotoOptions) -> AsciiPhotoRender {
    let cols = options.width;
    let rows = compute_target_rows(img.width(), img.height(), cols, options.char_aspect);

    match options.style {
        AsciiPhotoStyle::BrailleUltra => render_braille(img, cols, rows, options),
        AsciiPhotoStyle::SumiInkDense => {
            let ink = sample_ink_grid(img, cols, rows, options);
            map_ramp(&ink, cols, rows, options.style, SUMI_DENSE_RAMP)
        }
        AsciiPhotoStyle::WoodblockAtkinson => {
            let mut ink = sample_ink_grid(img, cols, rows, options);
            dither_atkinson(&mut ink, cols as usize, rows as usize, WOODBLOCK_RAMP.len());
            map_ramp(&ink, cols, rows, options.style, WOODBLOCK_RAMP)
        }
        AsciiPhotoStyle::FloydSteinbergInk => {
            let mut ink = sample_ink_grid(img, cols, rows, options);
            dither_floyd_steinberg(
                &mut ink,
                cols as usize,
                rows as usize,
                SUMI_DENSE_RAMP.len(),
            );
            map_ramp(&ink, cols, rows, options.style, SUMI_DENSE_RAMP)
        }
    }
}

fn validate_options(options: AsciiPhotoOptions) -> SutraResult<()> {
    if !(8..=240).contains(&options.width) {
        return Err(SutraError::Validation(format!(
            "ASCII target width must be between 8 and 240, got {}",
            options.width
        )));
    }
    if !(0.25..=3.0).contains(&options.contrast) {
        return Err(SutraError::Validation(
            "contrast must be between 0.25 and 3.0".to_string(),
        ));
    }
    if !(-0.5..=0.5).contains(&options.brightness) {
        return Err(SutraError::Validation(
            "brightness must be between -0.5 and 0.5".to_string(),
        ));
    }
    if !(0.0..=1.0).contains(&options.edge_boost) {
        return Err(SutraError::Validation(
            "edge_boost must be between 0.0 and 1.0".to_string(),
        ));
    }
    if !(0.5..=4.0).contains(&options.char_aspect) {
        return Err(SutraError::Validation(
            "char_aspect must be between 0.5 and 4.0".to_string(),
        ));
    }
    Ok(())
}

#[allow(
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss,
    clippy::cast_precision_loss
)]
fn compute_target_rows(src_w: u32, src_h: u32, target_cols: u32, char_aspect: f32) -> u32 {
    let scaled = (target_cols as f32 * (src_h as f32 / src_w as f32) / char_aspect).round();
    (scaled as u32).clamp(4, 160)
}

/// Produces a normalized ink-density grid in `[0.0, 1.0]` (`0.0` = paper, `1.0` = deep ink).
fn sample_ink_grid(
    img: &image::RgbaImage,
    width: u32,
    height: u32,
    options: AsciiPhotoOptions,
) -> Vec<f32> {
    let resized = image::imageops::resize(img, width, height, FilterType::Triangle);
    let w = width as usize;
    let h = height as usize;
    let mut ink = vec![0.0_f32; w * h];

    for y in 0..h {
        for x in 0..w {
            let px =
                resized.get_pixel(u32::try_from(x).unwrap_or(0), u32::try_from(y).unwrap_or(0));
            let lum = pixel_luma(px[0], px[1], px[2], px[3]);
            let adjusted =
                ((lum - 0.5) * options.contrast + 0.5 + options.brightness).clamp(0.0, 1.0);
            // Dark pixels receive heavy ink on light paper; invert flips for dark paper.
            ink[y * w + x] = if options.invert {
                adjusted
            } else {
                1.0 - adjusted
            };
        }
    }

    if options.edge_boost > 0.001 && w >= 3 && h >= 3 {
        apply_sobel_ink_boost(&mut ink, w, h, options.edge_boost);
    }

    ink
}

fn pixel_luma(r: u8, g: u8, b: u8, a: u8) -> f32 {
    let alpha = f32::from(a) / 255.0;
    let raw_luma = (0.2126 * f32::from(r) + 0.7152 * f32::from(g) + 0.0722 * f32::from(b)) / 255.0;
    // Composite transparent regions gently against light paper (1.0).
    raw_luma * alpha + (1.0 - alpha)
}

fn apply_sobel_ink_boost(ink: &mut [f32], w: usize, h: usize, boost: f32) {
    let src = ink.to_vec();
    for y in 1..(h - 1) {
        for x in 1..(w - 1) {
            let tl = src[(y - 1) * w + (x - 1)];
            let tc = src[(y - 1) * w + x];
            let tr = src[(y - 1) * w + (x + 1)];
            let ml = src[y * w + (x - 1)];
            let mr = src[y * w + (x + 1)];
            let bl = src[(y + 1) * w + (x - 1)];
            let bc = src[(y + 1) * w + x];
            let br = src[(y + 1) * w + (x + 1)];

            let gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
            let gy = -tl - 2.0 * tc - tr + bl + 2.0 * bc + br;
            let mag = (gx * gx + gy * gy).sqrt().min(1.0);
            let idx = y * w + x;
            ink[idx] = (src[idx] + mag * boost * 0.45).clamp(0.0, 1.0);
        }
    }
}

#[allow(clippy::cast_precision_loss)]
fn dither_atkinson(grid: &mut [f32], w: usize, h: usize, levels: usize) {
    let steps = (levels.saturating_sub(1)).max(1) as f32;
    for y in 0..h {
        for x in 0..w {
            let idx = y * w + x;
            let old = grid[idx].clamp(0.0, 1.0);
            let quantized = (old * steps).round() / steps;
            grid[idx] = quantized;
            // Atkinson distributes 6/8 of quantization error, keeping clean woodblock whites/blacks.
            let err = (old - quantized) / 8.0;
            diffuse(grid, w, h, x + 1, y, err);
            diffuse(grid, w, h, x + 2, y, err);
            if x > 0 {
                diffuse(grid, w, h, x - 1, y + 1, err);
            }
            diffuse(grid, w, h, x, y + 1, err);
            diffuse(grid, w, h, x + 1, y + 1, err);
            diffuse(grid, w, h, x, y + 2, err);
        }
    }
}

#[allow(clippy::cast_precision_loss)]
fn dither_floyd_steinberg(grid: &mut [f32], w: usize, h: usize, levels: usize) {
    let steps = (levels.saturating_sub(1)).max(1) as f32;
    for y in 0..h {
        for x in 0..w {
            let idx = y * w + x;
            let old = grid[idx].clamp(0.0, 1.0);
            let quantized = (old * steps).round() / steps;
            grid[idx] = quantized;
            let err = old - quantized;
            diffuse(grid, w, h, x + 1, y, err * (7.0 / 16.0));
            if x > 0 {
                diffuse(grid, w, h, x - 1, y + 1, err * (3.0 / 16.0));
            }
            diffuse(grid, w, h, x, y + 1, err * (5.0 / 16.0));
            diffuse(grid, w, h, x + 1, y + 1, err * (1.0 / 16.0));
        }
    }
}

fn diffuse(grid: &mut [f32], w: usize, h: usize, x: usize, y: usize, delta: f32) {
    if x < w && y < h {
        grid[y * w + x] = (grid[y * w + x] + delta).clamp(0.0, 1.0);
    }
}

#[allow(
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss,
    clippy::cast_precision_loss
)]
fn map_ramp(
    ink: &[f32],
    width: u32,
    height: u32,
    style: AsciiPhotoStyle,
    ramp: &[u8],
) -> AsciiPhotoRender {
    let w = width as usize;
    let h = height as usize;
    let max_idx = ramp.len().saturating_sub(1) as f32;

    let mut lines = Vec::with_capacity(h);
    let mut ink_levels = Vec::with_capacity(w * h);

    for y in 0..h {
        let mut line = String::with_capacity(w);
        for x in 0..w {
            let v = ink[y * w + x].clamp(0.0, 1.0);
            let ramp_idx = (v * max_idx).round() as usize;
            line.push(ramp[ramp_idx.min(ramp.len() - 1)] as char);
            ink_levels.push((v * 255.0).round() as u8);
        }
        lines.push(line);
    }

    AsciiPhotoRender {
        width,
        height,
        style,
        lines,
        ink_levels,
    }
}

/// High-density 2x4 Unicode Braille renderer (8 sub-pixels per cell + Atkinson binary dithering).
#[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
fn render_braille(
    img: &image::RgbaImage,
    cols: u32,
    rows: u32,
    options: AsciiPhotoOptions,
) -> AsciiPhotoRender {
    const DOT_BITS: [(usize, usize, u8); 8] = [
        (0, 0, 0x01),
        (0, 1, 0x02),
        (0, 2, 0x04),
        (1, 0, 0x08),
        (1, 1, 0x10),
        (1, 2, 0x20),
        (0, 3, 0x40),
        (1, 3, 0x80),
    ];

    let sub_w = cols * 2;
    let sub_h = rows * 4;
    let mut sub_ink = sample_ink_grid(img, sub_w, sub_h, options);
    let sw = sub_w as usize;
    let sh = sub_h as usize;

    // Preserve pre-dithered average density for per-cell GPU ink wash shading.
    let pre_dither = sub_ink.clone();
    dither_atkinson(&mut sub_ink, sw, sh, 2);

    let mut lines = Vec::with_capacity(rows as usize);
    let mut ink_levels = Vec::with_capacity((cols * rows) as usize);

    for cy in 0..(rows as usize) {
        let mut line = String::with_capacity((cols as usize) * 3);
        for cx in 0..(cols as usize) {
            let mut mask = 0u8;
            let mut avg = 0.0_f32;
            for (dx, dy, bit) in DOT_BITS {
                let idx = (cy * 4 + dy) * sw + (cx * 2 + dx);
                avg += pre_dither[idx];
                if sub_ink[idx] >= 0.5 {
                    mask |= bit;
                }
            }
            let ch = char::from_u32(0x2800 + u32::from(mask)).unwrap_or(' ');
            line.push(ch);
            ink_levels.push(((avg / 8.0) * 255.0).round() as u8);
        }
        lines.push(line);
    }

    AsciiPhotoRender {
        width: cols,
        height: rows,
        style: AsciiPhotoStyle::BrailleUltra,
        lines,
        ink_levels,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    fn horizontal_gradient_rgba(w: u32, h: u32) -> Vec<u8> {
        let mut buf = Vec::with_capacity((w * h * 4) as usize);
        for _y in 0..h {
            for x in 0..w {
                let shade = u8::try_from((x * 255) / w.saturating_sub(1).max(1)).unwrap_or(255);
                buf.extend_from_slice(&[shade, shade, shade, 255]);
            }
        }
        buf
    }

    #[test]
    fn validates_options_and_buffer_sizes() {
        let mut opts = AsciiPhotoOptions {
            width: 4,
            ..Default::default()
        };
        assert!(render_rgba_image(16, 16, &[0u8; 16 * 16 * 4], opts).is_err());

        opts.width = 32;
        assert!(render_rgba_image(16, 16, &[0u8; 10], opts).is_err());
        assert!(render_rgba_image(0, 16, &[], opts).is_err());
    }

    #[test]
    fn all_four_styles_render_consistent_dimensions_and_tonal_direction() {
        let rgba = horizontal_gradient_rgba(96, 64);

        for style in [
            AsciiPhotoStyle::SumiInkDense,
            AsciiPhotoStyle::WoodblockAtkinson,
            AsciiPhotoStyle::FloydSteinbergInk,
            AsciiPhotoStyle::BrailleUltra,
        ] {
            let opts = AsciiPhotoOptions {
                width: 40,
                style,
                edge_boost: 0.0,
                ..Default::default()
            };
            let rendered = render_rgba_image(96, 64, &rgba, opts).expect("render style");
            assert_eq!(rendered.width, 40);
            assert_eq!(rendered.lines.len(), rendered.height as usize);
            assert_eq!(
                rendered.ink_levels.len(),
                (rendered.width * rendered.height) as usize
            );
            for line in &rendered.lines {
                assert_eq!(line.chars().count(), 40);
            }

            // Left edge is black (heavy ink), right edge is white (light paper).
            let mid_row = (rendered.height / 2) as usize;
            let left_ink = rendered.ink_levels[mid_row * 40];
            let right_ink = rendered.ink_levels[mid_row * 40 + 39];
            assert!(
                left_ink > right_ink,
                "expected darker left ink ({left_ink}) > right ink ({right_ink}) for {style:?}"
            );
        }
    }

    #[test]
    fn invert_flips_ink_polarity_for_midnight_obsidian_theme() {
        let black_rgba = [0, 0, 0, 255].repeat(32 * 32);
        let light_paper = render_rgba_image(
            32,
            32,
            &black_rgba,
            AsciiPhotoOptions {
                width: 16,
                style: AsciiPhotoStyle::SumiInkDense,
                invert: false,
                edge_boost: 0.0,
                ..Default::default()
            },
        )
        .unwrap();
        let dark_paper = render_rgba_image(
            32,
            32,
            &black_rgba,
            AsciiPhotoOptions {
                width: 16,
                style: AsciiPhotoStyle::SumiInkDense,
                invert: true,
                edge_boost: 0.0,
                ..Default::default()
            },
        )
        .unwrap();

        assert!(light_paper.ink_levels[0] > 240);
        assert!(dark_paper.ink_levels[0] < 15);
    }

    #[test]
    fn braille_ultra_maps_solid_black_to_full_eight_dot_glyph() {
        let solid_black = [0, 0, 0, 255].repeat(32 * 32);
        let rendered = render_rgba_image(
            32,
            32,
            &solid_black,
            AsciiPhotoOptions {
                width: 16,
                style: AsciiPhotoStyle::BrailleUltra,
                edge_boost: 0.0,
                ..Default::default()
            },
        )
        .unwrap();
        assert!(rendered.lines[0].chars().all(|ch| ch == '⣿'));
    }

    #[test]
    fn encoded_png_roundtrips_through_decoder_cleanly() {
        let rgba = horizontal_gradient_rgba(48, 32);
        let img = image::RgbaImage::from_raw(48, 32, rgba).unwrap();
        let mut png_bytes = Vec::new();
        img.write_to(&mut Cursor::new(&mut png_bytes), image::ImageFormat::Png)
            .unwrap();

        let rendered = render_encoded_image(&png_bytes, AsciiPhotoOptions::default())
            .expect("decode and render PNG");
        assert_eq!(rendered.width, 64);
        assert!(rendered.height >= 4);
    }
}
