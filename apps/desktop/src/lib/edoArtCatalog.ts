export type EdoArtId =
  | 'great_wave'
  | 'crimson_cat'
  | 'red_fuji'
  | 'asakusa_cat'
  | 'shin_ohashi_rain'
  | 'rainy_shiba'
  | 'storm_fuji'
  | 'tea_spirit'
  | 'cherry_bullfinch'
  | 'snowy_gorge'
  | 'kojiro_edo'
  | 'spider_lily'
  | 'onmyoji_masks'
  | 'foxfire_spirit'
  | 'floral_veil';

export interface EdoAsciiArtwork {
  id: EdoArtId;
  title: string;
  kanji: string;
  artist: string;
  year: string;
  sourceNote: string;
  accent: string;
  coverAsciiUrl: string;
  bannerAsciiUrl: string;
  thumbAsciiUrl: string;
}

export const EDO_ASCII_ARTWORKS: Record<EdoArtId, EdoAsciiArtwork> = {
  great_wave: {
    id: 'great_wave',
    title: 'The Great Wave',
    kanji: '波',
    artist: 'Katsushika Hokusai',
    year: 'ca. 1830',
    sourceNote: 'The Metropolitan Museum of Art Open Access (CC0)',
    accent: '#7aa7c7',
    coverAsciiUrl: '/assets/edo-ascii/great_wave-cover.png',
    bannerAsciiUrl: '/assets/edo-ascii/great_wave-banner.png',
    thumbAsciiUrl: '/assets/edo-ascii/great_wave-thumb.png',
  },
  crimson_cat: {
    id: 'crimson_cat',
    title: 'Cat in Crimson Silk',
    kanji: '黒猫',
    artist: 'Curated Edo Collection',
    year: 'Pinterest',
    sourceNote: 'User-curated Edo Japan collection (to be credited in README)',
    accent: '#d65a4f',
    coverAsciiUrl: '/assets/edo-ascii/crimson_cat-cover.png',
    bannerAsciiUrl: '/assets/edo-ascii/crimson_cat-banner.png',
    thumbAsciiUrl: '/assets/edo-ascii/crimson_cat-thumb.png',
  },
  red_fuji: {
    id: 'red_fuji',
    title: 'Red Fuji at Dawn',
    kanji: '赤富士',
    artist: 'Katsushika Hokusai',
    year: 'ca. 1830',
    sourceNote: 'The Metropolitan Museum of Art Open Access (CC0)',
    accent: '#d67856',
    coverAsciiUrl: '/assets/edo-ascii/red_fuji-cover.png',
    bannerAsciiUrl: '/assets/edo-ascii/red_fuji-banner.png',
    thumbAsciiUrl: '/assets/edo-ascii/red_fuji-thumb.png',
  },
  asakusa_cat: {
    id: 'asakusa_cat',
    title: 'Window Cat at Asakusa',
    kanji: '窓猫',
    artist: 'Utagawa Hiroshige',
    year: '1857',
    sourceNote: 'The Metropolitan Museum of Art Open Access (CC0)',
    accent: '#d9a46c',
    coverAsciiUrl: '/assets/edo-ascii/asakusa_cat-cover.png',
    bannerAsciiUrl: '/assets/edo-ascii/asakusa_cat-banner.png',
    thumbAsciiUrl: '/assets/edo-ascii/asakusa_cat-thumb.png',
  },
  shin_ohashi_rain: {
    id: 'shin_ohashi_rain',
    title: 'Sudden Shower on Bridge',
    kanji: '夕立',
    artist: 'Utagawa Hiroshige',
    year: '1857',
    sourceNote: 'The Metropolitan Museum of Art Open Access (CC0)',
    accent: '#86aba4',
    coverAsciiUrl: '/assets/edo-ascii/shin_ohashi_rain-cover.png',
    bannerAsciiUrl: '/assets/edo-ascii/shin_ohashi_rain-banner.png',
    thumbAsciiUrl: '/assets/edo-ascii/shin_ohashi_rain-thumb.png',
  },
  rainy_shiba: {
    id: 'rainy_shiba',
    title: 'Rainy Day & Shiba',
    kanji: '紫陽花',
    artist: 'Kensuke Okazoe',
    year: '2021',
    sourceNote: 'User-curated Edo Japan collection (© Okazoe Kensuke)',
    accent: '#c97c8c',
    coverAsciiUrl: '/assets/edo-ascii/rainy_shiba-cover.png',
    bannerAsciiUrl: '/assets/edo-ascii/rainy_shiba-banner.png',
    thumbAsciiUrl: '/assets/edo-ascii/rainy_shiba-thumb.png',
  },
  storm_fuji: {
    id: 'storm_fuji',
    title: 'Storm Below Fuji',
    kanji: '白雨',
    artist: 'Katsushika Hokusai',
    year: 'ca. 1830',
    sourceNote: 'The Metropolitan Museum of Art Open Access (CC0)',
    accent: '#c4835c',
    coverAsciiUrl: '/assets/edo-ascii/storm_fuji-cover.png',
    bannerAsciiUrl: '/assets/edo-ascii/storm_fuji-banner.png',
    thumbAsciiUrl: '/assets/edo-ascii/storm_fuji-thumb.png',
  },
  tea_spirit: {
    id: 'tea_spirit',
    title: 'Warm Tea in Rain',
    kanji: '雨茶',
    artist: 'Curated Edo Collection',
    year: 'Pinterest',
    sourceNote: 'User-curated Edo Japan collection (to be credited in README)',
    accent: '#df8c7c',
    coverAsciiUrl: '/assets/edo-ascii/tea_spirit-cover.png',
    bannerAsciiUrl: '/assets/edo-ascii/tea_spirit-banner.png',
    thumbAsciiUrl: '/assets/edo-ascii/tea_spirit-thumb.png',
  },
  cherry_bullfinch: {
    id: 'cherry_bullfinch',
    title: 'Cherry & Bullfinches',
    kanji: '桜鳥',
    artist: 'Kubo Shunman',
    year: '19th c.',
    sourceNote: 'The Metropolitan Museum of Art Open Access (CC0)',
    accent: '#e0a998',
    coverAsciiUrl: '/assets/edo-ascii/cherry_bullfinch-cover.png',
    bannerAsciiUrl: '/assets/edo-ascii/cherry_bullfinch-banner.png',
    thumbAsciiUrl: '/assets/edo-ascii/cherry_bullfinch-thumb.png',
  },
  snowy_gorge: {
    id: 'snowy_gorge',
    title: 'Kiso Mountains in Snow',
    kanji: '木曽雪',
    artist: 'Utagawa Hiroshige',
    year: '1857',
    sourceNote: 'The Metropolitan Museum of Art Open Access (CC0)',
    accent: '#b8cad8',
    coverAsciiUrl: '/assets/edo-ascii/snowy_gorge-cover.png',
    bannerAsciiUrl: '/assets/edo-ascii/snowy_gorge-banner.png',
    thumbAsciiUrl: '/assets/edo-ascii/snowy_gorge-thumb.png',
  },
  kojiro_edo: {
    id: 'kojiro_edo',
    title: 'Road to Edo',
    kanji: '剣道',
    artist: 'Takehiko Inoue',
    year: 'Vagabond',
    sourceNote: 'Curated from user collection (to be credited in README)',
    accent: '#c9c2b2',
    coverAsciiUrl: '/assets/edo-ascii/kojiro_edo-cover.png',
    bannerAsciiUrl: '/assets/edo-ascii/kojiro_edo-banner.png',
    thumbAsciiUrl: '/assets/edo-ascii/kojiro_edo-thumb.png',
  },
  spider_lily: {
    id: 'spider_lily',
    title: 'Crimson Spider Lily',
    kanji: '彼岸花',
    artist: '@Wwtemx_design',
    year: 'Poster',
    sourceNote: 'Curated from user collection (to be credited in README)',
    accent: '#d64545',
    coverAsciiUrl: '/assets/edo-ascii/spider_lily-cover.png',
    bannerAsciiUrl: '/assets/edo-ascii/spider_lily-banner.png',
    thumbAsciiUrl: '/assets/edo-ascii/spider_lily-thumb.png',
  },
  onmyoji_masks: {
    id: 'onmyoji_masks',
    title: 'Shrine of Masks',
    kanji: '仮面',
    artist: '@末药 · Onmyōji',
    year: 'Fan Art',
    sourceNote: 'Curated from user collection (to be credited in README)',
    accent: '#78a6d8',
    coverAsciiUrl: '/assets/edo-ascii/onmyoji_masks-cover.png',
    bannerAsciiUrl: '/assets/edo-ascii/onmyoji_masks-banner.png',
    thumbAsciiUrl: '/assets/edo-ascii/onmyoji_masks-thumb.png',
  },
  foxfire_spirit: {
    id: 'foxfire_spirit',
    title: 'Cyan Foxfire Spirit',
    kanji: '狐火',
    artist: '@白川柏川 · Onmyōji',
    year: 'Fan Art',
    sourceNote: 'Curated from user collection (to be credited in README)',
    accent: '#6cc8cf',
    coverAsciiUrl: '/assets/edo-ascii/foxfire_spirit-cover.png',
    bannerAsciiUrl: '/assets/edo-ascii/foxfire_spirit-banner.png',
    thumbAsciiUrl: '/assets/edo-ascii/foxfire_spirit-thumb.png',
  },
  floral_veil: {
    id: 'floral_veil',
    title: 'Blossom Veil',
    kanji: '花影',
    artist: 'Curated Ink Collection',
    year: 'Portrait',
    sourceNote: 'Curated from user collection (to be credited in README)',
    accent: '#d6a4b4',
    coverAsciiUrl: '/assets/edo-ascii/floral_veil-cover.png',
    bannerAsciiUrl: '/assets/edo-ascii/floral_veil-banner.png',
    thumbAsciiUrl: '/assets/edo-ascii/floral_veil-thumb.png',
  },
};

export const EDO_ASCII_LIST: EdoAsciiArtwork[] = Object.values(EDO_ASCII_ARTWORKS);

const BOOK_COVER_KEY = 'sutra_v3_book_covers';
const ENTRY_ART_KEY = 'sutra_v3_entry_arts';

function readMap(key: string): Record<string, EdoArtId> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, EdoArtId>;
  } catch {
    return {};
  }
}

function writeMap(key: string, map: Record<string, EdoArtId>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors.
  }
}

export function getBookCoverArt(bookId: string, sortOrder = 0): EdoArtId {
  const saved = readMap(BOOK_COVER_KEY)[bookId];
  if (saved && EDO_ASCII_ARTWORKS[saved]) return saved;
  const defaults: EdoArtId[] = ['great_wave', 'spider_lily', 'onmyoji_masks', 'crimson_cat', 'red_fuji'];
  return defaults[Math.abs(sortOrder) % defaults.length];
}

export function setBookCoverArt(bookId: string, artId: EdoArtId): void {
  const map = readMap(BOOK_COVER_KEY);
  map[bookId] = artId;
  writeMap(BOOK_COVER_KEY, map);
}

export function getEntryArt(entryId: string, fallback: EdoArtId): EdoArtId {
  const saved = readMap(ENTRY_ART_KEY)[entryId];
  if (saved && EDO_ASCII_ARTWORKS[saved]) return saved;
  return fallback;
}

export function setEntryArt(entryId: string, artId: EdoArtId): void {
  const map = readMap(ENTRY_ART_KEY);
  map[entryId] = artId;
  writeMap(ENTRY_ART_KEY, map);
}
