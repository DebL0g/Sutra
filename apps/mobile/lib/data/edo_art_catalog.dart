import 'package:material_ui/material_ui.dart';

class EdoArtwork {
  final String id;
  final String title;
  final String kanji;
  final String artist;
  final String year;
  final Color accent;

  const EdoArtwork({
    required this.id,
    required this.title,
    required this.kanji,
    required this.artist,
    required this.year,
    required this.accent,
  });

  String get coverAsset => 'assets/edo-ascii/$id-cover.png';
  String get bannerAsset => 'assets/edo-ascii/$id-banner.png';
  String get thumbAsset => 'assets/edo-ascii/$id-thumb.png';
}

const List<EdoArtwork> kEdoArtworks = [
  EdoArtwork(
    id: 'great_wave',
    title: 'The Great Wave',
    kanji: '波',
    artist: 'Katsushika Hokusai',
    year: 'ca. 1830',
    accent: Color(0xFF7AA7C7),
  ),
  EdoArtwork(
    id: 'crimson_cat',
    title: 'Cat in Crimson Silk',
    kanji: '黒猫',
    artist: 'Curated Edo Collection',
    year: 'Pinterest',
    accent: Color(0xFFD65A4F),
  ),
  EdoArtwork(
    id: 'red_fuji',
    title: 'Red Fuji at Dawn',
    kanji: '赤富士',
    artist: 'Katsushika Hokusai',
    year: 'ca. 1830',
    accent: Color(0xFFD67856),
  ),
  EdoArtwork(
    id: 'asakusa_cat',
    title: 'Window Cat at Asakusa',
    kanji: '窓猫',
    artist: 'Utagawa Hiroshige',
    year: '1857',
    accent: Color(0xFFD9A46C),
  ),
  EdoArtwork(
    id: 'shin_ohashi_rain',
    title: 'Sudden Shower on Bridge',
    kanji: '夕立',
    artist: 'Utagawa Hiroshige',
    year: '1857',
    accent: Color(0xFF86ABA4),
  ),
  EdoArtwork(
    id: 'rainy_shiba',
    title: 'Rainy Day & Shiba',
    kanji: '紫陽花',
    artist: 'Kensuke Okazoe',
    year: '2021',
    accent: Color(0xFFC97C8C),
  ),
  EdoArtwork(
    id: 'storm_fuji',
    title: 'Storm Below Fuji',
    kanji: '白雨',
    artist: 'Katsushika Hokusai',
    year: 'ca. 1830',
    accent: Color(0xFFC4835C),
  ),
  EdoArtwork(
    id: 'tea_spirit',
    title: 'Warm Tea in Rain',
    kanji: '雨茶',
    artist: 'Curated Edo Collection',
    year: 'Pinterest',
    accent: Color(0xFFDF8C7C),
  ),
  EdoArtwork(
    id: 'cherry_bullfinch',
    title: 'Cherry & Bullfinches',
    kanji: '桜鳥',
    artist: 'Kubo Shunman',
    year: '19th c.',
    accent: Color(0xFFE0A998),
  ),
  EdoArtwork(
    id: 'snowy_gorge',
    title: 'Kiso Mountains in Snow',
    kanji: '木曽雪',
    artist: 'Utagawa Hiroshige',
    year: '1857',
    accent: Color(0xFFB8CAD8),
  ),
  EdoArtwork(
    id: 'kojiro_edo',
    title: 'Road to Edo',
    kanji: '剣道',
    artist: 'Takehiko Inoue',
    year: 'Vagabond',
    accent: Color(0xFFC9C2B2),
  ),
  EdoArtwork(
    id: 'spider_lily',
    title: 'Crimson Spider Lily',
    kanji: '彼岸花',
    artist: '@Wwtemx_design',
    year: 'Poster',
    accent: Color(0xFFD64545),
  ),
  EdoArtwork(
    id: 'onmyoji_masks',
    title: 'Shrine of Masks',
    kanji: '仮面',
    artist: '@末药 · Onmyōji',
    year: 'Fan Art',
    accent: Color(0xFF78A6D8),
  ),
  EdoArtwork(
    id: 'foxfire_spirit',
    title: 'Cyan Foxfire Spirit',
    kanji: '狐火',
    artist: '@白川柏川 · Onmyōji',
    year: 'Fan Art',
    accent: Color(0xFF6CC8CF),
  ),
  EdoArtwork(
    id: 'floral_veil',
    title: 'Blossom Veil',
    kanji: '花影',
    artist: 'Curated Ink Collection',
    year: 'Portrait',
    accent: Color(0xFFD6A4B4),
  ),
];

EdoArtwork artworkById(String id) {
  for (final art in kEdoArtworks) {
    if (art.id == id) return art;
  }
  return kEdoArtworks.first;
}

EdoArtwork defaultArtworkForBook(int sortOrder) {
  const defaults = [
    'great_wave',
    'spider_lily',
    'onmyoji_masks',
    'crimson_cat',
    'red_fuji',
  ];
  return artworkById(defaults[sortOrder.abs() % defaults.length]);
}
