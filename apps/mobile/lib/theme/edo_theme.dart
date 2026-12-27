import 'package:material_ui/material_ui.dart';

/// Shared Edo woodblock × HD-2D palette matching SUTRA Windows Desktop.
class EdoColors {
  static const Color duskBg = Color(0xFF1D1714);
  static const Color duskWarm = Color(0xFF2B201A);
  static const Color moonlitBg = Color(0xFF101522);
  static const Color moonlitDeep = Color(0xFF1A253B);

  static const Color washi = Color(0xFFF6EFE0);
  static const Color washiWarm = Color(0xFFEEE3CE);
  static const Color washiNote = Color(0xFFF3E2B8);
  static const Color washiLine = Color(0xFFDCD1BC);

  static const Color sumi = Color(0xFF1E1916);
  static const Color sumiSoft = Color(0xFF4F463E);
  static const Color sumiMuted = Color(0xFF817568);

  static const Color vermilion = Color(0xFFB53B2B);
  static const Color indigoSilk = Color(0xFF23394D);
  static const Color indigoDeep = Color(0xFF182838);
  static const Color rawHemp = Color(0xFF4A3D31);
  static const Color brass = Color(0xFFC9A052);
  static const Color lanternAmber = Color(0xFFE8B058);
  static const Color woodDark = Color(0xFF332219);
  static const Color woodLight = Color(0xFF563B2B);
}

enum InkFontPreset {
  brushInk,
  woodblock,
  softPen,
  edoPixel,
}

class InkFontSpec {
  final InkFontPreset preset;
  final String label;
  final String kanji;
  final String displayFamily;
  final String bodyFamily;
  final String uiFamily;

  const InkFontSpec({
    required this.preset,
    required this.label,
    required this.kanji,
    required this.displayFamily,
    required this.bodyFamily,
    required this.uiFamily,
  });
}

const Map<InkFontPreset, InkFontSpec> kInkFonts = {
  InkFontPreset.brushInk: InkFontSpec(
    preset: InkFontPreset.brushInk,
    label: 'Brush Ink',
    kanji: '筆',
    displayFamily: 'YujiBoku',
    bodyFamily: 'KleeOne',
    uiFamily: 'Silkscreen',
  ),
  InkFontPreset.woodblock: InkFontSpec(
    preset: InkFontPreset.woodblock,
    label: 'Woodblock',
    kanji: '版',
    displayFamily: 'KaiseiDecol',
    bodyFamily: 'KleeOne',
    uiFamily: 'Silkscreen',
  ),
  InkFontPreset.softPen: InkFontSpec(
    preset: InkFontPreset.softPen,
    label: 'Soft Pen',
    kanji: '墨',
    displayFamily: 'KleeOne',
    bodyFamily: 'KleeOne',
    uiFamily: 'Silkscreen',
  ),
  InkFontPreset.edoPixel: InkFontSpec(
    preset: InkFontPreset.edoPixel,
    label: 'Edo Pixel',
    kanji: '点',
    displayFamily: 'DotGothic16',
    bodyFamily: 'DotGothic16',
    uiFamily: 'Silkscreen',
  ),
};

class MoodChopSpec {
  final String emotionKind;
  final String kanji;
  final String label;
  final String subtitle;
  final Color inkColor;

  const MoodChopSpec({
    required this.emotionKind,
    required this.kanji,
    required this.label,
    required this.subtitle,
    required this.inkColor,
  });
}

const List<MoodChopSpec> kMoodChops = [
  MoodChopSpec(
    emotionKind: 'joy',
    kanji: '晴',
    label: 'Great',
    subtitle: 'Bright & clear skies',
    inkColor: Color(0xFFB53B2B),
  ),
  MoodChopSpec(
    emotionKind: 'gratitude',
    kanji: '和',
    label: 'Good',
    subtitle: 'Warm & harmonious',
    inkColor: Color(0xFFB9722E),
  ),
  MoodChopSpec(
    emotionKind: 'serenity',
    kanji: '静',
    label: 'Calm',
    subtitle: 'Quiet & unhurried',
    inkColor: Color(0xFF3E6E64),
  ),
  MoodChopSpec(
    emotionKind: 'quiet_hope',
    kanji: '平',
    label: 'Okay-ish',
    subtitle: 'Mixed or neutral',
    inkColor: Color(0xFF2B2623),
  ),
  MoodChopSpec(
    emotionKind: 'exhaustion',
    kanji: '眠',
    label: 'Tired',
    subtitle: 'Heavy eyes, low battery',
    inkColor: Color(0xFF475776),
  ),
  MoodChopSpec(
    emotionKind: 'melancholy',
    kanji: '雨',
    label: 'Not Good',
    subtitle: 'Overcast & heavy',
    inkColor: Color(0xFF36556B),
  ),
  MoodChopSpec(
    emotionKind: 'grief',
    kanji: '嵐',
    label: 'Rough',
    subtitle: 'Stormy & overwhelmed',
    inkColor: Color(0xFF8B2E3C),
  ),
];

/// Resolves the dominant mood chop using the same emotion mapping as Desktop.
MoodChopSpec moodChopFromKinds(Iterable<({String kind, int intensity})> emotions) {
  final sorted = emotions.toList()
    ..sort((a, b) => b.intensity.compareTo(a.intensity));
  if (sorted.isEmpty) return kMoodChops[3];
  final kind = sorted.first.kind;
  switch (kind) {
    case 'joy':
      return kMoodChops[0];
    case 'gratitude':
    case 'wonder':
    case 'clarity':
      return kMoodChops[1];
    case 'serenity':
      return kMoodChops[2];
    case 'quiet_hope':
      return kMoodChops[3];
    case 'exhaustion':
      return kMoodChops[4];
    case 'melancholy':
    case 'longing':
      return kMoodChops[5];
    case 'grief':
    case 'anxiety':
    case 'restless':
    case 'quiet_anger':
      return kMoodChops[6];
    default:
      return kMoodChops[3];
  }
}

const List<String> kMoodTags = [
  'grateful',
  'cozy',
  'busy',
  'stressed',
  'proud',
  'anxious',
  'inspired',
  'lonely',
];
