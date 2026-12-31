export type HistoryCategory =
  | 'origins'
  | 'leadership'
  | 'language'
  | 'culture'
  | 'community';

export interface HistoryItem {
  id: string;
  title: string;
  era: string;
  category: HistoryCategory;
  summary: string;
  source: string;
  authorName: string;
  ownerId: string;
  isSeed?: boolean;
  isLocalOnly?: boolean;
  createdAtMs: number;
}

export const HISTORY_CATEGORY_LABELS: Record<HistoryCategory | 'all', string> = {
  all: 'All Eras',
  origins: 'Origins',
  leadership: 'Leadership & Clans',
  language: 'Language',
  culture: 'Festivals & Arts',
  community: 'Community Stories',
};

export const SEED_HISTORY_ENTRIES: HistoryItem[] = [
  {
    id: 'hist-origins-shere',
    title: 'Ancestral Roots in the Shere Hills',
    era: 'Pre-19th Century',
    category: 'origins',
    summary:
      'According to Anaguta oral tradition, the people descend from an ancestor named Uguta who settled near the rocky caves and highlands of the Shere Hills overlooking present-day Jos North, Plateau State. These granite hills formed natural defensive sanctuaries known as upana.',
    source: 'Anaguta Oral Tradition & Heritage Archives',
    authorName: 'Iguta Path Curators',
    ownerId: 'system',
    isSeed: true,
    createdAtMs: 1,
  },
  {
    id: 'hist-name-bow',
    title: 'Meaning of "Anaguta" — People of the Bow',
    era: 'Traditional Heritage',
    category: 'culture',
    summary:
      'The name Anaguta derives from "Uta" (bow) and honors the community’s historic skill as hunters, archers, and highland defenders. An individual member is traditionally called Unaguta, while the mother tongue is Iguta (ISO 639-3: nar).',
    source: 'Plateau State Cultural Surveys & Ethnologue',
    authorName: 'Iguta Path Curators',
    ownerId: 'system',
    isSeed: true,
    createdAtMs: 2,
  },
  {
    id: 'hist-five-clans',
    title: 'The Five Core Clans & Ujah Chieftaincy',
    era: '19th–20th Century',
    category: 'leadership',
    summary:
      'The Anaguta Chiefdom unites five historic clans: Anabor (Nabor), Andoho, Anagohom (Nagohom), Andugom (Targwong), and Andirgiza (Rigiza). Traditional leadership is vested in the paramount ruler holding the title Ujah Anaguta, a first-class stool in Plateau State.',
    source: 'Plateau Traditional Council Records',
    authorName: 'Iguta Path Curators',
    ownerId: 'system',
    isSeed: true,
    createdAtMs: 3,
  },
  {
    id: 'hist-duodecimal',
    title: 'The Base-12 (Duodecimal) Counting System',
    era: 'Linguistic Heritage',
    category: 'language',
    summary:
      'Iguta preserves one of West Africa’s notable duodecimal counting systems. Rather than grouping by ten, traditional arithmetic builds around twelve (rūkūrə̀), with dedicated words for 11 (bɛ̀rɛ̀ŋ) and multiples formed with àkùr — so 24 is àkùr rɛ̀ːpú (two twelves).',
    source: 'Max Planck Institute Numeral Systems Archive',
    authorName: 'Iguta Path Curators',
    ownerId: 'system',
    isSeed: true,
    createdAtMs: 4,
  },
  {
    id: 'hist-festivals',
    title: 'Tukunku & Usundaka Festivals',
    era: 'Annual Tradition',
    category: 'culture',
    summary:
      'The Tukunku and Usundaka festivals bring together Anaguta communities across Jos North to celebrate harvest, unity, and heritage. Ceremonies feature Uganga barrel drums, Ukalangu hourglass drums, traditional dances, and ceremonial garments such as Ubitu and Ukurbi gupan.',
    source: 'Anaguta Heritage Archive',
    authorName: 'Iguta Path Curators',
    ownerId: 'system',
    isSeed: true,
    createdAtMs: 5,
  },
  {
    id: 'hist-documentation',
    title: 'Modern Linguistic Documentation',
    era: '1979 – Present',
    category: 'language',
    summary:
      'Following Kiyoshi Shimizu’s 1979 comparative study of Northern Jos Plateau languages and later morphological analyses of the Andirgiza dialect (Ado 2017), community scholars and younger speakers continue working to record, teach, and revitalize Iguta for new generations.',
    source: 'Shimizu (1979); Ado (2017); NAPiD',
    authorName: 'Iguta Path Curators',
    ownerId: 'system',
    isSeed: true,
    createdAtMs: 6,
  },
];
