//! Core domain models for SUTRA: physical books, two-page daily spreads,
//! multi-emotion blending, vermilion hanko stamps, sealed flaps, time-capsules,
//! and attachments.

use crate::{SutraError, SutraResult};
use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use sutra_protocol::{BookId, EntryId};
use uuid::Uuid;

/// Paper & binding themes inspired by Edo Japanese and ancient Chinese ink books.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BookTheme {
    /// Warm handmade Washi / Xuan rice paper with charcoal Sumi ink and vermilion seals.
    WashiInk,
    /// Dark charcoal pages with bone-white & warm amber ink for late-night writing.
    MidnightObsidian,
    /// Deep indigo silk cover with cool moonlit paper and slate ink.
    IndigoSilk,
    /// Warm bamboo parchment with sepia-brown brushwork.
    BambooScroll,
}

/// Silk cover color swatches available on the wooden bookshelf.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CoverFabric {
    CharcoalSilk,
    IndigoCloth,
    VermilionBrocade,
    MossLinen,
    RawHemp,
}

/// A physical thread-bound book sitting on the user's wooden shelf.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Book {
    pub id: BookId,
    pub title: String,
    pub subtitle: String,
    pub theme: BookTheme,
    pub cover_fabric: CoverFabric,
    /// Single-character or short seal inscription carved into the cover's vermilion hanko.
    pub seal_inscription: String,
    /// Optional custom ASCII cover engraving.
    pub cover_ascii: String,
    pub sort_order: i32,
    pub is_archived: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl Book {
    /// Creates a new validated book with sensible Edo ink defaults.
    pub fn new(
        title: impl Into<String>,
        subtitle: impl Into<String>,
        theme: BookTheme,
        cover_fabric: CoverFabric,
    ) -> SutraResult<Self> {
        let title = title.into().trim().to_string();
        if title.is_empty() {
            return Err(SutraError::Validation(
                "book title must not be empty".to_string(),
            ));
        }
        if title.chars().count() > 80 {
            return Err(SutraError::Validation(
                "book title must be 80 characters or fewer".to_string(),
            ));
        }

        let now = Utc::now();
        Ok(Self {
            id: BookId::new(),
            title,
            subtitle: subtitle.into().trim().to_string(),
            theme,
            cover_fabric,
            seal_inscription: "経".to_string(),
            cover_ascii: String::new(),
            sort_order: 0,
            is_archived: false,
            created_at: now,
            updated_at: now,
        })
    }
}

/// Nuanced emotional primitives that users can blend freely on each spread.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EmotionKind {
    Serenity,
    Clarity,
    QuietHope,
    Gratitude,
    Joy,
    Wonder,
    Melancholy,
    Longing,
    Exhaustion,
    Grief,
    Anxiety,
    Restless,
    QuietAnger,
    Custom,
}

/// One weighted emotion within a spread's multi-emotion blend.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct EmotionWeight {
    pub kind: EmotionKind,
    /// Optional custom label (used when `kind == EmotionKind::Custom`, or to personalize).
    pub label: Option<String>,
    /// Intensity from `1` (faint undercurrent) to `100` (overwhelming).
    pub intensity: u8,
}

impl EmotionWeight {
    /// Constructs a validated emotion weight (`intensity` must be within `1..=100`).
    pub fn new(kind: EmotionKind, intensity: u8, label: Option<String>) -> SutraResult<Self> {
        if !(1..=100).contains(&intensity) {
            return Err(SutraError::Validation(format!(
                "emotion intensity must be between 1 and 100, got {intensity}"
            )));
        }
        let cleaned_label = label
            .map(|value| value.trim().to_string())
            .filter(|value| !value.is_empty());
        if kind == EmotionKind::Custom && cleaned_label.is_none() {
            return Err(SutraError::Validation(
                "custom emotions must include a non-empty label".to_string(),
            ));
        }
        Ok(Self {
            kind,
            label: cleaned_label,
            intensity,
        })
    }
}

/// Animated high-render Sumi-e ASCII scenes driven by the spread's blended emotions.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SumiSceneKind {
    /// Layered Shan-shui mountains with drifting mist (Serenity, Clarity).
    MistMountains,
    /// Swaying bamboo stalks in diagonal ink rain (Melancholy, Longing).
    BambooRain,
    /// Warm temple lantern with floating firefly motes (`QuietHope`, Gratitude).
    TempleLantern,
    /// Expanding pond ripples with gliding koi (Joy, Wonder).
    KoiRipples,
    /// Slow curling incense smoke rising upward (Exhaustion, Grief).
    IncenseSmoke,
    /// Wind-swept squall clouds with lightning flashes (Anxiety, Restless, `QuietAnger`).
    StormInk,
}

/// Summary derived from blending all weighted emotions on a spread.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct EmotionBlendSummary {
    /// Dominant emotion kind (highest intensity), if any emotions were recorded.
    pub dominant: Option<EmotionKind>,
    /// Emotional valence in `[-1.0, 1.0]` (heavy/painful to luminous/uplifting).
    pub valence: f32,
    /// Emotional arousal in `[0.0, 1.0]` (still/quiet to charged/turbulent).
    pub arousal: f32,
    /// Recommended living Sumi-e ASCII scene for this spread.
    pub scene: SumiSceneKind,
    /// Normalized intensity in `[0.15, 1.0]` for pacing animation speed/density.
    pub scene_intensity: f32,
}

impl EmotionKind {
    /// Maps an emotion primitive to its `(valence, arousal)` coordinates and natural Sumi-e scene.
    #[must_use]
    pub const fn affective_profile(self) -> (f32, f32, SumiSceneKind) {
        match self {
            Self::Serenity => (0.65, 0.15, SumiSceneKind::MistMountains),
            Self::Clarity => (0.55, 0.30, SumiSceneKind::MistMountains),
            Self::QuietHope => (0.70, 0.40, SumiSceneKind::TempleLantern),
            Self::Gratitude => (0.80, 0.35, SumiSceneKind::TempleLantern),
            Self::Joy => (0.95, 0.70, SumiSceneKind::KoiRipples),
            Self::Wonder => (0.85, 0.60, SumiSceneKind::KoiRipples),
            Self::Melancholy => (-0.45, 0.25, SumiSceneKind::BambooRain),
            Self::Longing => (-0.30, 0.40, SumiSceneKind::BambooRain),
            Self::Exhaustion => (-0.50, 0.12, SumiSceneKind::IncenseSmoke),
            Self::Grief => (-0.85, 0.30, SumiSceneKind::IncenseSmoke),
            Self::Anxiety => (-0.65, 0.85, SumiSceneKind::StormInk),
            Self::Restless => (-0.35, 0.80, SumiSceneKind::StormInk),
            Self::QuietAnger => (-0.75, 0.78, SumiSceneKind::StormInk),
            Self::Custom => (0.0, 0.45, SumiSceneKind::MistMountains),
        }
    }
}

/// Blends an arbitrary list of weighted emotions into an affective vector and Sumi-e scene.
#[must_use]
pub fn analyze_emotion_blend(emotions: &[EmotionWeight]) -> EmotionBlendSummary {
    if emotions.is_empty() {
        return EmotionBlendSummary {
            dominant: None,
            valence: 0.0,
            arousal: 0.2,
            scene: SumiSceneKind::MistMountains,
            scene_intensity: 0.35,
        };
    }

    let mut total_weight = 0.0_f32;
    let mut weighted_valence = 0.0_f32;
    let mut weighted_arousal = 0.0_f32;
    let mut emotion_count = 0.0_f32;
    let mut dominant: Option<&EmotionWeight> = None;

    for item in emotions {
        let weight = f32::from(item.intensity);
        let (v, a, _) = item.kind.affective_profile();
        total_weight += weight;
        weighted_valence += v * weight;
        weighted_arousal += a * weight;
        emotion_count += 1.0;

        let is_stronger = match dominant {
            None => true,
            Some(best) => item.intensity > best.intensity,
        };
        if is_stronger {
            dominant = Some(item);
        }
    }

    let dominant_weight = dominant.expect("non-empty emotions always has a dominant element");
    let (_, _, scene) = dominant_weight.kind.affective_profile();
    if total_weight <= 0.0 {
        return EmotionBlendSummary {
            dominant: Some(dominant_weight.kind),
            valence: 0.0,
            arousal: 0.2,
            scene,
            scene_intensity: 0.15,
        };
    }
    let avg_intensity = (total_weight / (emotion_count * 100.0)).clamp(0.15, 1.0);

    EmotionBlendSummary {
        dominant: Some(dominant_weight.kind),
        valence: (weighted_valence / total_weight).clamp(-1.0, 1.0),
        arousal: (weighted_arousal / total_weight).clamp(0.0, 1.0),
        scene,
        scene_intensity: avg_intensity,
    }
}

/// Vermilion Hanko seal stamped onto a spread.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct HankoStamp {
    /// Short kanji/kana/symbol (1-4 characters), e.g., `静`, `覚`, `心`, `印`.
    pub glyph: String,
    /// Optional caption beneath the seal.
    pub caption: Option<String>,
    pub stamped_at: DateTime<Utc>,
}

/// Spillover continuation page when an entry grows beyond the first two-page spread.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ContinuationPage {
    pub page_number: u32,
    pub body: String,
}

/// Supported multi-modal attachments taped or inked onto a spread page.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AttachmentKind {
    /// Photo converted to high-render Sumi-ink ASCII Polaroid.
    PhotoAsciiPolaroid,
    /// Voice recording with animated ASCII soundwave preview.
    VoiceMemo,
    /// Freehand Sumi-ink / ASCII-brush sketch.
    InkDoodle,
    /// Translucent rice-paper Fusen sticky margin note pinned to the page edge.
    MarginNote,
}

/// Metadata record for an attachment linked to a spread entry.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Attachment {
    pub id: Uuid,
    pub entry_id: EntryId,
    pub kind: AttachmentKind,
    /// Which side of the spread (`left` = The Day, `right` = The Truth).
    pub side: SpreadSide,
    pub title: String,
    /// Inline ASCII representation (for Polaroids, doodles, or waveform bars).
    pub ascii_payload: Option<String>,
    /// Optional binary blob key (e.g. encrypted audio or original photo hash).
    pub blob_ref: Option<String>,
    /// Optional duration in milliseconds (for voice memos).
    pub duration_ms: Option<u32>,
    pub created_at: DateTime<Utc>,
}

/// Left vs. right page of the open physical spread.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SpreadSide {
    LeftDay,
    RightTruth,
}

/// A two-page journal spread ("The Day" on the left, "The Truth" on the right).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SpreadEntry {
    pub id: EntryId,
    pub book_id: BookId,
    /// Calendar date of the entry (`YYYY-MM-DD`).
    pub entry_date: NaiveDate,
    pub title: String,
    /// Left page: what happened during the day (events, facts, moments).
    pub day_narrative: String,
    /// Right page: how it *actually* felt beneath the surface.
    pub truth_narrative: String,
    /// Continuation pages when a day overflows the initial 2-page spread.
    pub extra_pages: Vec<ContinuationPage>,
    /// Multi-emotion blend with independent intensities (`1..=100`).
    pub emotions: Vec<EmotionWeight>,
    /// Physical energy level (`0..=100`).
    pub energy_level: Option<u8>,
    /// Mental calm / stillness level (`0..=100`).
    pub calm_level: Option<u8>,
    /// Somatic check-in: how the body felt (e.g. "tight shoulders, warm hands").
    pub body_feel: String,
    /// Optional vermilion hanko stamp pressed onto the page.
    pub hanko_stamp: Option<HankoStamp>,
    /// Optional folded rice-paper secret flap for raw private notes.
    pub sealed_flap: Option<String>,
    /// Optional future timestamp: while `now < unlock_at`, the spread stays sealed.
    pub time_capsule_unlock_at: Option<DateTime<Utc>>,
    /// Silk ribbon bookmark flag.
    pub is_bookmarked: bool,
    /// Set when the user performs the Impermanence ("Let Go") burn ritual.
    pub burned_at: Option<DateTime<Utc>>,
    pub tags: Vec<String>,
    pub version: u64,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl SpreadEntry {
    /// Creates a blank daily spread for the given book and calendar date.
    #[must_use]
    pub fn new(book_id: BookId, entry_date: NaiveDate) -> Self {
        let now = Utc::now();
        Self {
            id: EntryId::new(),
            book_id,
            entry_date,
            title: String::new(),
            day_narrative: String::new(),
            truth_narrative: String::new(),
            extra_pages: Vec::new(),
            emotions: Vec::new(),
            energy_level: None,
            calm_level: None,
            body_feel: String::new(),
            hanko_stamp: None,
            sealed_flap: None,
            time_capsule_unlock_at: None,
            is_bookmarked: false,
            burned_at: None,
            tags: Vec::new(),
            version: 1,
            created_at: now,
            updated_at: now,
        }
    }

    /// Validates numeric bounds and invariants before persistence.
    pub fn validate(&self) -> SutraResult<()> {
        if let Some(energy) = self.energy_level {
            if energy > 100 {
                return Err(SutraError::Validation(format!(
                    "energy_level must be <= 100, got {energy}"
                )));
            }
        }
        if let Some(calm) = self.calm_level {
            if calm > 100 {
                return Err(SutraError::Validation(format!(
                    "calm_level must be <= 100, got {calm}"
                )));
            }
        }
        for emotion in &self.emotions {
            if !(1..=100).contains(&emotion.intensity) {
                return Err(SutraError::Validation(format!(
                    "emotion intensity must be 1..=100, got {}",
                    emotion.intensity
                )));
            }
        }
        Ok(())
    }

    /// Returns `true` if this entry is currently locked as a future time capsule.
    #[must_use]
    pub fn is_time_capsule_locked(&self, now: DateTime<Utc>) -> bool {
        self.time_capsule_unlock_at
            .is_some_and(|unlock_at| now < unlock_at)
    }

    /// Returns a redacted copy if the entry is still time-capsule locked at `now`,
    /// preserving only header metadata so the sealed wax stamp can be rendered safely.
    #[must_use]
    pub fn view_at(&self, now: DateTime<Utc>) -> Self {
        if !self.is_time_capsule_locked(now) {
            return self.clone();
        }
        let mut sealed = self.clone();
        sealed.day_narrative.clear();
        sealed.truth_narrative.clear();
        sealed.extra_pages.clear();
        sealed.body_feel.clear();
        sealed.sealed_flap = None;
        sealed
    }

    /// Computes the live Sumi-e emotion blend for this spread.
    #[must_use]
    pub fn emotion_summary(&self) -> EmotionBlendSummary {
        analyze_emotion_blend(&self.emotions)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Duration;

    #[test]
    fn book_rejects_empty_and_overlong_titles() {
        assert!(Book::new("   ", "", BookTheme::WashiInk, CoverFabric::CharcoalSilk).is_err());
        let long_title = "a".repeat(81);
        assert!(Book::new(long_title, "", BookTheme::WashiInk, CoverFabric::RawHemp).is_err());

        let valid = Book::new(
            "  Daily Chronicle  ",
            "  Winter 2026 ",
            BookTheme::WashiInk,
            CoverFabric::IndigoCloth,
        )
        .expect("valid book");
        assert_eq!(valid.title, "Daily Chronicle");
        assert_eq!(valid.subtitle, "Winter 2026");
        assert_eq!(valid.seal_inscription, "経");
    }

    #[test]
    fn emotion_weight_validates_bounds_and_custom_label() {
        assert!(EmotionWeight::new(EmotionKind::Serenity, 0, None).is_err());
        assert!(EmotionWeight::new(EmotionKind::Serenity, 101, None).is_err());
        assert!(EmotionWeight::new(EmotionKind::Custom, 50, Some("   ".into())).is_err());

        let custom = EmotionWeight::new(EmotionKind::Custom, 75, Some("Nostalgic".into()))
            .expect("valid custom emotion");
        assert_eq!(custom.label.as_deref(), Some("Nostalgic"));
    }

    #[test]
    fn emotion_blender_combines_mixed_feelings_accurately() {
        let empty = analyze_emotion_blend(&[]);
        assert_eq!(empty.dominant, None);
        assert_eq!(empty.scene, SumiSceneKind::MistMountains);

        let mixed = vec![
            EmotionWeight::new(EmotionKind::QuietHope, 80, None).unwrap(),
            EmotionWeight::new(EmotionKind::Exhaustion, 60, None).unwrap(),
            EmotionWeight::new(EmotionKind::Anxiety, 20, None).unwrap(),
        ];
        let summary = analyze_emotion_blend(&mixed);
        assert_eq!(summary.dominant, Some(EmotionKind::QuietHope));
        assert_eq!(summary.scene, SumiSceneKind::TempleLantern);
        assert!(summary.valence > 0.0, "hope outweighs exhaustion+anxiety");
        assert!((0.0..=1.0).contains(&summary.arousal));
        assert!((0.15..=1.0).contains(&summary.scene_intensity));
    }

    #[test]
    fn time_capsule_redacts_body_until_unlock_timestamp() {
        let date = NaiveDate::from_ymd_opt(2026, 12, 24).unwrap();
        let mut entry = SpreadEntry::new(BookId::new(), date);
        let now = Utc::now();
        entry.title = "Letter to Next Year".into();
        entry.day_narrative = "Snow fell softly outside.".into();
        entry.truth_narrative = "I am scared but proud of how far I came.".into();
        entry.sealed_flap = Some("Secret vow".into());
        entry.time_capsule_unlock_at = Some(now + Duration::days(30));

        assert!(entry.is_time_capsule_locked(now));
        let locked_view = entry.view_at(now);
        assert_eq!(locked_view.title, "Letter to Next Year");
        assert_eq!(locked_view.day_narrative, "");
        assert_eq!(locked_view.truth_narrative, "");
        assert!(locked_view.sealed_flap.is_none());

        let future = now + Duration::days(31);
        assert!(!entry.is_time_capsule_locked(future));
        let unlocked_view = entry.view_at(future);
        assert_eq!(unlocked_view.day_narrative, entry.day_narrative);
        assert_eq!(unlocked_view.truth_narrative, entry.truth_narrative);
        assert_eq!(unlocked_view.sealed_flap, entry.sealed_flap);
    }
}
