import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const DATA_DIR = process.env.DATA_DIR?.trim()
  ? path.resolve(process.env.DATA_DIR.trim())
  : path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'moviebook.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer',
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      email TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      claimed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS movies (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      language TEXT NOT NULL,
      genres TEXT NOT NULL,
      duration TEXT NOT NULL,
      rating REAL NOT NULL DEFAULT 4.5,
      release_year INTEGER NOT NULL DEFAULT 2024,
      release_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'now_showing',
      is_trending INTEGER NOT NULL DEFAULT 0,
      is_top_rated INTEGER NOT NULL DEFAULT 0,
      is_popular INTEGER NOT NULL DEFAULT 0,
      certificate TEXT NOT NULL DEFAULT 'UA',
      director TEXT NOT NULL DEFAULT '',
      synopsis TEXT NOT NULL DEFAULT '',
      poster_url TEXT NOT NULL DEFAULT '',
      trailer_url TEXT NOT NULL DEFAULT '',
      artwork_variant TEXT NOT NULL DEFAULT '',
      base_price INTEGER NOT NULL DEFAULT 240,
      featured_order INTEGER NOT NULL DEFAULT 100,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS theatres (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      location TEXT NOT NULL,
      distance TEXT NOT NULL,
      format TEXT NOT NULL,
      amenities TEXT NOT NULL,
      price_multiplier REAL NOT NULL DEFAULT 1.0
    );

    CREATE TABLE IF NOT EXISTS showtimes (
      id TEXT PRIMARY KEY,
      time TEXT NOT NULL,
      label TEXT NOT NULL,
      format TEXT NOT NULL,
      price_delta INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS coupons (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      discount_type TEXT NOT NULL,
      discount_value REAL NOT NULL,
      max_discount REAL NOT NULL DEFAULT 0,
      min_amount REAL NOT NULL DEFAULT 0,
      expiry_date TEXT NOT NULL,
      max_uses_per_user INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      booking_ref TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL,
      movie_id TEXT NOT NULL,
      movie_title TEXT NOT NULL,
      movie_language TEXT NOT NULL,
      theatre_id TEXT NOT NULL,
      theatre_name TEXT NOT NULL,
      theatre_location TEXT NOT NULL,
      date_iso TEXT NOT NULL,
      date_label TEXT NOT NULL,
      showtime_id TEXT NOT NULL,
      showtime_time TEXT NOT NULL,
      format TEXT NOT NULL,
      seats TEXT NOT NULL,
      seat_count INTEGER NOT NULL,
      seat_tier_summary TEXT NOT NULL,
      original_amount REAL NOT NULL,
      convenience_fee REAL NOT NULL,
      coupon_code TEXT NOT NULL DEFAULT '',
      discount_amount REAL NOT NULL DEFAULT 0,
      final_amount REAL NOT NULL,
      payment_method TEXT NOT NULL,
      payment_provider TEXT NOT NULL,
      payment_reference TEXT NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'pending',
      booking_status TEXT NOT NULL DEFAULT 'pending',
      email_sent INTEGER NOT NULL DEFAULT 0,
      email_html TEXT NOT NULL DEFAULT '',
      guest_name TEXT NOT NULL,
      guest_email TEXT NOT NULL,
      guest_phone TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS seat_locks (
      id TEXT PRIMARY KEY,
      movie_id TEXT NOT NULL,
      theatre_id TEXT NOT NULL,
      date_iso TEXT NOT NULL,
      showtime_id TEXT NOT NULL,
      seat_id TEXT NOT NULL,
      booking_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(movie_id, theatre_id, date_iso, showtime_id, seat_id)
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      email TEXT NOT NULL,
      reset_code TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS snacks (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      price REAL NOT NULL,
      image_url TEXT NOT NULL,
      is_available INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 100,
      created_at TEXT NOT NULL
    );
  `);

  // Safe migration for bookings snack columns
  const bookingCols = db.prepare('PRAGMA table_info(bookings)').all() as Array<{ name: string }>;
  const colNames = new Set(bookingCols.map((c) => c.name));
  if (!colNames.has('snack_items')) {
    db.exec("ALTER TABLE bookings ADD COLUMN snack_items TEXT NOT NULL DEFAULT '[]';");
  }
  if (!colNames.has('snacks_amount')) {
    db.exec('ALTER TABLE bookings ADD COLUMN snacks_amount REAL NOT NULL DEFAULT 0;');
  }

  // Safe migration for movies poster sync metadata columns
  const movieCols = db.prepare('PRAGMA table_info(movies)').all() as Array<{ name: string }>;
  const movieColNames = new Set(movieCols.map((c) => c.name));
  if (!movieColNames.has('tmdb_id')) {
    db.exec("ALTER TABLE movies ADD COLUMN tmdb_id TEXT NOT NULL DEFAULT '';");
  }
  if (!movieColNames.has('poster_source')) {
    db.exec("ALTER TABLE movies ADD COLUMN poster_source TEXT NOT NULL DEFAULT '';");
  }
  if (!movieColNames.has('poster_synced_at')) {
    db.exec("ALTER TABLE movies ADD COLUMN poster_synced_at TEXT NOT NULL DEFAULT '';");
  }

  seedInitialData();

  // Tag existing local posters with source='local' if empty
  db.exec(
    "UPDATE movies SET poster_source = 'local' WHERE poster_url LIKE '/src/assets/%' AND poster_source = '';"
  );
}

interface SeedMovie {
  id: string;
  title: string;
  language: string;
  genres: string[];
  duration: string;
  rating: number;
  releaseYear: number;
  releaseDate: string;
  status: 'now_showing' | 'coming_soon' | 'upcoming_uncertain';
  isTrending: boolean;
  isTopRated: boolean;
  isPopular: boolean;
  certificate: string;
  director: string;
  synopsis: string;
  posterUrl?: string;
  trailerUrl?: string;
  artworkVariant: string;
  basePrice: number;
  featuredOrder: number;
}

const SEED_MOVIES: SeedMovie[] = [
  // --- Featured 6 Now Showing (keeping the homepage's exact first 6 cards intact) ---
  {
    id: 'kalki-2898-ad',
    title: 'Kalki 2898 AD',
    language: 'Telugu',
    genres: ['Sci-Fi', 'Action'],
    duration: '3h 01m',
    rating: 4.8,
    releaseYear: 2024,
    releaseDate: '2024-06-27',
    status: 'now_showing',
    isTrending: true,
    isTopRated: true,
    isPopular: true,
    certificate: 'UA',
    director: 'Nag Ashwin',
    synopsis:
      'Set in a fractured future desert citadel of Kasi, a reluctant bounty hunter is drawn into an ancient prophecy bridging fallen empires and humanity’s final hope.',
    posterUrl: '/src/assets/images/poster_kalki_2898_1797323320395.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=kQDd1AhGIHk',
    artworkVariant: 'kalki',
    basePrice: 260,
    featuredOrder: 1,
  },
  {
    id: 'dune-part-two',
    title: 'Dune: Part Two',
    language: 'English',
    genres: ['Sci-Fi', 'Adventure', 'Action'],
    duration: '2h 46m',
    rating: 4.9,
    releaseYear: 2024,
    releaseDate: '2024-03-01',
    status: 'now_showing',
    isTrending: true,
    isTopRated: true,
    isPopular: true,
    certificate: 'UA',
    director: 'Denis Villeneuve',
    synopsis:
      'Paul Atreides unites with Chani and the Fremen while seeking justice against the conspirators who destroyed his family on the sweeping sands of Arrakis.',
    posterUrl: '/src/assets/images/poster_dune_part_two_1797323319819.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=Way9Dexny3w',
    artworkVariant: 'dune',
    basePrice: 280,
    featuredOrder: 2,
  },
  {
    id: 'spider-man-no-way-home',
    title: 'Spider-Man: No Way Home',
    language: 'English',
    genres: ['Action', 'Adventure', 'Sci-Fi'],
    duration: '2h 28m',
    rating: 4.8,
    releaseYear: 2021,
    releaseDate: '2021-12-17',
    status: 'now_showing',
    isTrending: true,
    isTopRated: true,
    isPopular: true,
    certificate: 'UA',
    director: 'Jon Watts',
    synopsis:
      'When a fractured spell opens golden gateways across realities, Peter Parker must confront formidable echoes from other worlds and redefine what it means to be a hero.',
    trailerUrl: 'https://www.youtube.com/watch?v=JfVOs4VSpmA',
    artworkVariant: 'spiderman',
    basePrice: 250,
    featuredOrder: 3,
  },
  {
    id: 'inside-out-2',
    title: 'Inside Out 2',
    language: 'English',
    genres: ['Animation', 'Family', 'Comedy'],
    duration: '1h 36m',
    rating: 4.7,
    releaseYear: 2024,
    releaseDate: '2024-06-14',
    status: 'now_showing',
    isTrending: true,
    isTopRated: false,
    isPopular: true,
    certificate: 'U',
    director: 'Kelsey Mann',
    synopsis:
      'Joy, Sadness, Anger, Fear, and Disgust navigate a sudden renovation of Headquarters when Riley enters her teenage years and unforgettable new emotions arrive.',
    trailerUrl: 'https://www.youtube.com/watch?v=LEjhY15eCx0',
    artworkVariant: 'inside-out',
    basePrice: 220,
    featuredOrder: 4,
  },
  {
    id: 'oppenheimer',
    title: 'Oppenheimer',
    language: 'English',
    genres: ['Drama', 'Thriller'],
    duration: '3h 00m',
    rating: 4.9,
    releaseYear: 2023,
    releaseDate: '2023-07-21',
    status: 'now_showing',
    isTrending: false,
    isTopRated: true,
    isPopular: true,
    certificate: 'A',
    director: 'Christopher Nolan',
    synopsis:
      'An intimate portrait of theoretical physicist J. Robert Oppenheimer and the high-stakes race at Los Alamos that forever reshaped modern history.',
    posterUrl: '/src/assets/images/poster_oppenheimer_1797323321801.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=uYPbbksJxIg',
    artworkVariant: 'oppenheimer',
    basePrice: 280,
    featuredOrder: 5,
  },
  {
    id: 'barbie',
    title: 'Barbie',
    language: 'English',
    genres: ['Comedy', 'Adventure'],
    duration: '1h 54m',
    rating: 4.6,
    releaseYear: 2023,
    releaseDate: '2023-07-21',
    status: 'now_showing',
    isTrending: true,
    isTopRated: false,
    isPopular: true,
    certificate: 'UA',
    director: 'Greta Gerwig',
    synopsis:
      'Leaving behind a sun-soaked paradise of pastel perfection, Barbie and Ken embark on a witty, luminous journey of self-discovery into the real world.',
    posterUrl: '/src/assets/images/poster_barbie_1797323320924.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=pBk4NYhWNMM',
    artworkVariant: 'barbie',
    basePrice: 230,
    featuredOrder: 6,
  },

  // --- Remaining Telugu Movies ---
  {
    id: 'sita-ramam',
    title: 'Sita Ramam',
    language: 'Telugu',
    genres: ['Romance', 'Drama'],
    duration: '2h 43m',
    rating: 4.9,
    releaseYear: 2022,
    releaseDate: '2022-08-05',
    status: 'now_showing',
    isTrending: false,
    isTopRated: true,
    isPopular: true,
    certificate: 'U',
    director: 'Hanu Raghavapudi',
    synopsis:
      'An orphaned soldier stationed in Kashmir receives heartfelt letters from Sita Mahalakshmi, sparking a timeless love story uncovered twenty years later.',
    artworkVariant: 'sita-ramam',
    basePrice: 220,
    featuredOrder: 7,
  },
  {
    id: 'akasham-lo-oka-tara',
    title: 'Akasham Lo Oka Tara',
    language: 'Telugu',
    genres: ['Drama', 'Family'],
    duration: '2h 20m',
    rating: 4.5,
    releaseYear: 2026,
    releaseDate: 'Release Date TBA',
    status: 'upcoming_uncertain',
    isTrending: true,
    isTopRated: false,
    isPopular: false,
    certificate: 'U',
    director: 'Pavan Sadineni',
    synopsis:
      'An uplifting journey of dreams and determination beneath endless skies. Theatrical release schedule and advance bookings are yet to be officially confirmed.',
    artworkVariant: 'akasham-tara',
    basePrice: 220,
    featuredOrder: 31,
  },
  {
    id: 'pushpa-2',
    title: 'Pushpa 2: The Rule',
    language: 'Telugu',
    genres: ['Action', 'Drama', 'Thriller'],
    duration: '3h 20m',
    rating: 4.7,
    releaseYear: 2024,
    releaseDate: '2024-12-05',
    status: 'now_showing',
    isTrending: true,
    isTopRated: false,
    isPopular: true,
    certificate: 'UA',
    director: 'Sukumar',
    synopsis:
      'Pushpa Raj expands his red-sandalwood syndicate across borders while facing an unrelenting showdown with ruthless rivals and law enforcement.',
    artworkVariant: 'pushpa-2',
    basePrice: 260,
    featuredOrder: 8,
  },
  {
    id: 'hi-nanna',
    title: 'Hi Nanna',
    language: 'Telugu',
    genres: ['Romance', 'Drama', 'Family'],
    duration: '2h 35m',
    rating: 4.8,
    releaseYear: 2023,
    releaseDate: '2023-12-07',
    status: 'now_showing',
    isTrending: false,
    isTopRated: true,
    isPopular: true,
    certificate: 'U',
    director: 'Shouryuv',
    synopsis:
      'A doting single father and his six-year-old daughter meet a compassionate stranger whose gentle presence unlocks treasured memories of the past.',
    artworkVariant: 'hi-nanna',
    basePrice: 210,
    featuredOrder: 9,
  },
  {
    id: 'jersey',
    title: 'Jersey',
    language: 'Telugu',
    genres: ['Drama', 'Family'],
    duration: '2h 40m',
    rating: 4.9,
    releaseYear: 2019,
    releaseDate: '2019-04-19',
    status: 'now_showing',
    isTrending: false,
    isTopRated: true,
    isPopular: true,
    certificate: 'U',
    director: 'Gowtam Tinnanuri',
    synopsis:
      'A gifted cricketer in his mid-thirties returns to the pitch against impossible odds to fulfill his young son’s heartfelt wish for a national jersey.',
    artworkVariant: 'jersey',
    basePrice: 200,
    featuredOrder: 10,
  },
  {
    id: 'eega',
    title: 'Eega',
    language: 'Telugu',
    genres: ['Action', 'Sci-Fi', 'Comedy'],
    duration: '2h 25m',
    rating: 4.7,
    releaseYear: 2012,
    releaseDate: '2012-07-06',
    status: 'now_showing',
    isTrending: false,
    isTopRated: true,
    isPopular: false,
    certificate: 'UA',
    director: 'S. S. Rajamouli',
    synopsis:
      'Reincarnated as a tiny housefly, a young man uses wit and fearless ingenuity to protect his beloved from an arrogant tycoon.',
    artworkVariant: 'eega',
    basePrice: 190,
    featuredOrder: 11,
  },
  {
    id: 'rrr',
    title: 'RRR',
    language: 'Telugu',
    genres: ['Action', 'Adventure', 'Drama'],
    duration: '3h 07m',
    rating: 4.9,
    releaseYear: 2022,
    releaseDate: '2022-03-25',
    status: 'now_showing',
    isTrending: true,
    isTopRated: true,
    isPopular: true,
    certificate: 'UA',
    director: 'S. S. Rajamouli',
    synopsis:
      'Two legendary revolutionaries forge an unbreakable brotherhood in 1920s Delhi before confronting a brutal imperial regime.',
    artworkVariant: 'rrr',
    basePrice: 260,
    featuredOrder: 12,
  },

  // --- Hindi Movies ---
  {
    id: 'dhurandhar',
    title: 'Dhurandhar',
    language: 'Hindi',
    genres: ['Action', 'Thriller'],
    duration: '2h 35m',
    rating: 4.6,
    releaseYear: 2026,
    releaseDate: 'Coming Soon — 2026',
    status: 'coming_soon',
    isTrending: true,
    isTopRated: false,
    isPopular: false,
    certificate: 'UA',
    director: 'Aditya Dhar',
    synopsis:
      'An intense covert espionage saga following operatives deep behind hostile lines. Official cinema showtimes open closer to theatrical premiere.',
    artworkVariant: 'dhurandhar',
    basePrice: 250,
    featuredOrder: 32,
  },
  {
    id: '3-idiots',
    title: '3 Idiots',
    language: 'Hindi',
    genres: ['Comedy', 'Drama'],
    duration: '2h 50m',
    rating: 4.9,
    releaseYear: 2009,
    releaseDate: '2009-12-25',
    status: 'now_showing',
    isTrending: false,
    isTopRated: true,
    isPopular: true,
    certificate: 'UA',
    director: 'Rajkumar Hirani',
    synopsis:
      'Two friends embark on a heartfelt road trip across India to find their lost college companion who taught them to chase excellence over fear.',
    artworkVariant: '3-idiots',
    basePrice: 200,
    featuredOrder: 13,
  },
  {
    id: 'dangal',
    title: 'Dangal',
    language: 'Hindi',
    genres: ['Drama', 'Action', 'Family'],
    duration: '2h 41m',
    rating: 4.8,
    releaseYear: 2016,
    releaseDate: '2016-12-23',
    status: 'now_showing',
    isTrending: false,
    isTopRated: true,
    isPopular: true,
    certificate: 'U',
    director: 'Nitesh Tiwari',
    synopsis:
      'Former wrestler Mahavir Singh Phogat trains his daughters Geeta and Babita to defy convention and claim historic Commonwealth gold.',
    artworkVariant: 'dangal',
    basePrice: 210,
    featuredOrder: 14,
  },
  {
    id: 'jawan',
    title: 'Jawan',
    language: 'Hindi',
    genres: ['Action', 'Thriller'],
    duration: '2h 49m',
    rating: 4.6,
    releaseYear: 2023,
    releaseDate: '2023-09-07',
    status: 'now_showing',
    isTrending: true,
    isTopRated: false,
    isPopular: true,
    certificate: 'UA',
    director: 'Atlee',
    synopsis:
      'A prison warden leads a fearless squad of women to right systemic wrongs while confronting a ruthless arms dealer linked to his forgotten past.',
    artworkVariant: 'jawan',
    basePrice: 250,
    featuredOrder: 15,
  },
  {
    id: 'chhaava',
    title: 'Chhaava',
    language: 'Hindi',
    genres: ['Action', 'Drama'],
    duration: '2h 41m',
    rating: 4.7,
    releaseYear: 2025,
    releaseDate: '2025-02-14',
    status: 'now_showing',
    isTrending: true,
    isTopRated: true,
    isPopular: true,
    certificate: 'UA',
    director: 'Laxman Utekar',
    synopsis:
      'An epic historical tribute chronicling the indomitable courage, military brilliance, and sacrifice of Chhatrapati Sambhaji Maharaj.',
    artworkVariant: 'chhaava',
    basePrice: 260,
    featuredOrder: 16,
  },
  {
    id: 'stree-2',
    title: 'Stree 2',
    language: 'Hindi',
    genres: ['Horror', 'Comedy'],
    duration: '2h 27m',
    rating: 4.6,
    releaseYear: 2024,
    releaseDate: '2024-08-15',
    status: 'now_showing',
    isTrending: true,
    isTopRated: false,
    isPopular: true,
    certificate: 'UA',
    director: 'Amar Kaushik',
    synopsis:
      'When a terrifying headless entity known as Sarkata haunts the town of Chanderi, Vicky and his quirky gang must summon Stree to save everyone.',
    artworkVariant: 'stree-2',
    basePrice: 230,
    featuredOrder: 17,
  },

  // --- Tamil Movies ---
  {
    id: 'maharaja',
    title: 'Maharaja',
    language: 'Tamil',
    genres: ['Thriller', 'Drama'],
    duration: '2h 21m',
    rating: 4.8,
    releaseYear: 2024,
    releaseDate: '2024-06-14',
    status: 'now_showing',
    isTrending: true,
    isTopRated: true,
    isPopular: true,
    certificate: 'UA',
    director: 'Nithilan Saminathan',
    synopsis:
      'A mild-mannered barber walks into a police station claiming his beloved iron dustbin “Lakshmi” was stolen, setting off a razor-sharp mystery.',
    artworkVariant: 'maharaja',
    basePrice: 220,
    featuredOrder: 18,
  },
  {
    id: 'vikram',
    title: 'Vikram',
    language: 'Tamil',
    genres: ['Action', 'Thriller'],
    duration: '2h 55m',
    rating: 4.8,
    releaseYear: 2022,
    releaseDate: '2022-06-03',
    status: 'now_showing',
    isTrending: true,
    isTopRated: true,
    isPopular: true,
    certificate: 'UA',
    director: 'Lokesh Kanagaraj',
    synopsis:
      'A special black-ops investigator tracks a masked vigilante group targeting corrupt officials and a sprawling narcotics cartel.',
    artworkVariant: 'vikram',
    basePrice: 240,
    featuredOrder: 19,
  },
  {
    id: 'ninety-six',
    title: '96',
    language: 'Tamil',
    genres: ['Romance', 'Drama'],
    duration: '2h 38m',
    rating: 4.9,
    releaseYear: 2018,
    releaseDate: '2018-10-04',
    status: 'now_showing',
    isTrending: false,
    isTopRated: true,
    isPopular: true,
    certificate: 'U',
    director: 'C. Prem Kumar',
    synopsis:
      'Twenty-two years after high school, two sweethearts reunite for one bittersweet night in Chennai, revisiting unspoken feelings and cherished memories.',
    artworkVariant: 'ninety-six',
    basePrice: 200,
    featuredOrder: 20,
  },
  {
    id: 'leo',
    title: 'Leo',
    language: 'Tamil',
    genres: ['Action', 'Thriller'],
    duration: '2h 44m',
    rating: 4.5,
    releaseYear: 2023,
    releaseDate: '2023-10-19',
    status: 'now_showing',
    isTrending: true,
    isTopRated: false,
    isPopular: true,
    certificate: 'UA',
    director: 'Lokesh Kanagaraj',
    synopsis:
      'A peaceful café owner in Himachal Pradesh becomes a local hero overnight, drawing ruthless figures from a shadowy past right to his doorstep.',
    artworkVariant: 'leo',
    basePrice: 240,
    featuredOrder: 21,
  },
  {
    id: 'amaran',
    title: 'Amaran',
    language: 'Tamil',
    genres: ['Action', 'Drama'],
    duration: '2h 49m',
    rating: 4.8,
    releaseYear: 2024,
    releaseDate: '2024-10-31',
    status: 'now_showing',
    isTrending: true,
    isTopRated: true,
    isPopular: true,
    certificate: 'UA',
    director: 'Rajkumar Periasamy',
    synopsis:
      'The inspiring true story of Major Mukund Varadarajan, celebrating his extraordinary valor in uniform and his enduring love story.',
    artworkVariant: 'amaran',
    basePrice: 230,
    featuredOrder: 22,
  },

  // --- Malayalam Movies ---
  {
    id: 'premalu',
    title: 'Premalu',
    language: 'Malayalam',
    genres: ['Romance', 'Comedy'],
    duration: '2h 36m',
    rating: 4.7,
    releaseYear: 2024,
    releaseDate: '2024-02-09',
    status: 'now_showing',
    isTrending: true,
    isTopRated: false,
    isPopular: true,
    certificate: 'U',
    director: 'Girish A. D.',
    synopsis:
      'Moving to Hyderabad for GATE coaching, carefree Sachin falls head over heels for sharp-witted Reenu, leading to delightful comedic chaos.',
    artworkVariant: 'premalu',
    basePrice: 210,
    featuredOrder: 23,
  },
  {
    id: 'manjummel-boys',
    title: 'Manjummel Boys',
    language: 'Malayalam',
    genres: ['Adventure', 'Thriller', 'Drama'],
    duration: '2h 15m',
    rating: 4.8,
    releaseYear: 2024,
    releaseDate: '2024-02-22',
    status: 'now_showing',
    isTrending: true,
    isTopRated: true,
    isPopular: true,
    certificate: 'U',
    director: 'Chidambaram',
    synopsis:
      'A group of childhood friends from Kochi face the ultimate test of courage and loyalty when one of them falls into the treacherous Guna Caves.',
    artworkVariant: 'manjummel',
    basePrice: 220,
    featuredOrder: 24,
  },
  {
    id: 'drishyam',
    title: 'Drishyam',
    language: 'Malayalam',
    genres: ['Thriller', 'Drama'],
    duration: '2h 40m',
    rating: 4.9,
    releaseYear: 2013,
    releaseDate: '2013-12-19',
    status: 'now_showing',
    isTrending: false,
    isTopRated: true,
    isPopular: true,
    certificate: 'U',
    director: 'Jeethu Joseph',
    synopsis:
      'Cable-TV operator Georgekutty uses every ounce of his cinema-honed wit to shield his family when an unforeseen tragedy threatens to tear them apart.',
    artworkVariant: 'drishyam',
    basePrice: 200,
    featuredOrder: 25,
  },
  {
    id: 'bangalore-days',
    title: 'Bangalore Days',
    language: 'Malayalam',
    genres: ['Drama', 'Romance', 'Comedy'],
    duration: '2h 51m',
    rating: 4.8,
    releaseYear: 2014,
    releaseDate: '2014-05-30',
    status: 'now_showing',
    isTrending: false,
    isTopRated: true,
    isPopular: true,
    certificate: 'U',
    director: 'Anjali Menon',
    synopsis:
      'Three spirited cousins move to Bengaluru, chasing dreams, heartbreak, racing bikes, and unforgettable moments of friendship.',
    artworkVariant: 'bangalore-days',
    basePrice: 200,
    featuredOrder: 26,
  },

  // --- Kannada Movies ---
  {
    id: 'kantara',
    title: 'Kantara',
    language: 'Kannada',
    genres: ['Action', 'Thriller', 'Drama'],
    duration: '2h 28m',
    rating: 4.8,
    releaseYear: 2022,
    releaseDate: '2022-09-30',
    status: 'now_showing',
    isTrending: true,
    isTopRated: true,
    isPopular: true,
    certificate: 'UA',
    director: 'Rishab Shetty',
    synopsis:
      'In a coastal Karnataka forest village, a fiery Kambala champion stands between ancestral folklore spirits and forces eyeing sacred land.',
    artworkVariant: 'kantara',
    basePrice: 230,
    featuredOrder: 27,
  },
  {
    id: '777-charlie',
    title: '777 Charlie',
    language: 'Kannada',
    genres: ['Adventure', 'Drama', 'Family'],
    duration: '2h 44m',
    rating: 4.9,
    releaseYear: 2022,
    releaseDate: '2022-06-10',
    status: 'now_showing',
    isTrending: false,
    isTopRated: true,
    isPopular: true,
    certificate: 'UA',
    director: 'Kiranraj K',
    synopsis:
      'A lonely factory worker’s guarded world transforms forever when a spirited Labrador named Charlie bursts into his life on a Himalayan journey.',
    artworkVariant: 'charlie-777',
    basePrice: 210,
    featuredOrder: 28,
  },
  {
    id: 'kgf-chapter-2',
    title: 'KGF Chapter 2',
    language: 'Kannada',
    genres: ['Action', 'Drama'],
    duration: '2h 48m',
    rating: 4.7,
    releaseYear: 2022,
    releaseDate: '2022-04-14',
    status: 'now_showing',
    isTrending: true,
    isTopRated: true,
    isPopular: true,
    certificate: 'UA',
    director: 'Prashanth Neel',
    synopsis:
      'Rocky establishes undisputed dominion over the blood-soaked Kolar Gold Fields while formidable enemies converge from every corner.',
    artworkVariant: 'kgf-2',
    basePrice: 250,
    featuredOrder: 29,
  },

  // --- Remaining English Movies ---
  {
    id: 'interstellar',
    title: 'Interstellar',
    language: 'English',
    genres: ['Sci-Fi', 'Adventure', 'Drama'],
    duration: '2h 49m',
    rating: 4.9,
    releaseYear: 2014,
    releaseDate: '2014-11-07',
    status: 'now_showing',
    isTrending: true,
    isTopRated: true,
    isPopular: true,
    certificate: 'UA',
    director: 'Christopher Nolan',
    synopsis:
      'With Earth facing ecological collapse, former pilot Cooper journeys through a distant wormhole in search of a habitable home for humanity.',
    artworkVariant: 'interstellar',
    basePrice: 290,
    featuredOrder: 30,
  },
  {
    id: 'inception',
    title: 'Inception',
    language: 'English',
    genres: ['Sci-Fi', 'Action', 'Thriller'],
    duration: '2h 28m',
    rating: 4.9,
    releaseYear: 2010,
    releaseDate: '2010-07-16',
    status: 'now_showing',
    isTrending: false,
    isTopRated: true,
    isPopular: true,
    certificate: 'UA',
    director: 'Christopher Nolan',
    synopsis:
      'Dom Cobb, a skilled thief who extracts secrets from the subconscious during dream states, is offered redemption through one impossible mission: inception.',
    artworkVariant: 'inception',
    basePrice: 270,
    featuredOrder: 33,
  },
];

function seedInitialData(): void {
  const now = new Date().toISOString();

  // Seed Movies (insert if missing so admin edits persist across restarts)
  const movieCount = (db.prepare('SELECT COUNT(*) as c FROM movies').get() as { c: number }).c;
  if (movieCount === 0) {
    const insertMovie = db.prepare(`
      INSERT INTO movies (
        id, title, language, genres, duration, rating, release_year, release_date,
        status, is_trending, is_top_rated, is_popular, certificate, director, synopsis,
        poster_url, trailer_url, artwork_variant, base_price, featured_order, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const m of SEED_MOVIES) {
      insertMovie.run(
        m.id,
        m.title,
        m.language,
        JSON.stringify(m.genres),
        m.duration,
        m.rating,
        m.releaseYear,
        m.releaseDate,
        m.status,
        m.isTrending ? 1 : 0,
        m.isTopRated ? 1 : 0,
        m.isPopular ? 1 : 0,
        m.certificate,
        m.director,
        m.synopsis,
        m.posterUrl ?? '',
        m.trailerUrl ?? '',
        m.artworkVariant,
        m.basePrice,
        m.featuredOrder,
        now
      );
    }
  }

  // Seed Theatres
  const theatreCount = (db.prepare('SELECT COUNT(*) as c FROM theatres').get() as { c: number }).c;
  if (theatreCount === 0) {
    const insertTheatre = db.prepare(`
      INSERT INTO theatres (id, name, location, distance, format, amenities, price_multiplier)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const theatres = [
      ['grand-velvet-imax', 'Grand Velvet IMAX', 'Banjara Hills Promenade', '1.8 km', 'IMAX Laser & Dolby Atmos', ['Leather Recliners', 'Caramel Popcorn Bar', 'Valet Parking'], 1.15],
      ['royal-cocoa-cinema', 'Royal Cocoa Picture Palace', 'Jubilee Avenue', '3.2 km', '4K Laser Projection', ['Reserved Lounge', 'Artisan Café', 'Wheelchair Access'], 1.0],
      ['caramel-plaza-multiplex', 'Caramel Plaza Cineplex', 'Indiranagar Central', '4.5 km', 'Dolby Cinema & 70mm', ['Wide Aisles', 'In-Seat Service', 'Acoustic Hall'], 1.1],
      ['bijou-heritage-house', 'The Bijou Gold House', 'Heritage Square', '5.1 km', 'Classic Digital & Atmos', ['Balcony Seating', 'Vintage Café', 'Acoustic Wood Paneling'], 0.95],
    ] as const;

    for (const t of theatres) {
      insertTheatre.run(t[0], t[1], t[2], t[3], t[4], JSON.stringify(t[5]), t[6]);
    }
  }

  // Seed Showtimes
  const showtimeCount = (db.prepare('SELECT COUNT(*) as c FROM showtimes').get() as { c: number }).c;
  if (showtimeCount === 0) {
    const insertShow = db.prepare(`
      INSERT INTO showtimes (id, time, label, format, price_delta)
      VALUES (?, ?, ?, ?, ?)
    `);
    const shows = [
      ['st-1030', '10:30 AM', 'Morning Matinee', '2D Classic', -30],
      ['st-1345', '01:45 PM', 'Afternoon', 'Dolby Atmos', 0],
      ['st-1715', '05:15 PM', 'Golden Hour', 'IMAX Laser', 40],
      ['st-2030', '08:30 PM', 'Prime Evening', 'IMAX Laser', 60],
      ['st-2300', '11:00 PM', 'Late Night', '2D Classic', -10],
    ] as const;
    for (const s of shows) {
      insertShow.run(s[0], s[1], s[2], s[3], s[4]);
    }
  }

  // Seed Required Coupons (FIRST50, MOVIE20, WELCOME100, WEEKEND15)
  const couponCount = (db.prepare('SELECT COUNT(*) as c FROM coupons').get() as { c: number }).c;
  if (couponCount === 0) {
    const insertCoupon = db.prepare(`
      INSERT INTO coupons (
        id, code, title, description, discount_type, discount_value,
        max_discount, min_amount, expiry_date, max_uses_per_user, is_active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const coupons = [
      [
        'cp-first50',
        'FIRST50',
        '50% Off First Booking',
        'Enjoy 50% off up to ₹200 on your first cinema ticket booking (min ₹250).',
        'percent',
        50,
        200,
        250,
        '2027-12-31',
        1,
        1,
      ],
      [
        'cp-movie20',
        'MOVIE20',
        '20% Cinema Classic',
        'Save 20% up to ₹180 on any booking above ₹300.',
        'percent',
        20,
        180,
        300,
        '2027-12-31',
        3,
        1,
      ],
      [
        'cp-welcome100',
        'WELCOME100',
        'Flat ₹100 Instant Off',
        'Get ₹100 off on ticket orders of ₹350 or more.',
        'flat',
        100,
        100,
        350,
        '2027-12-31',
        1,
        1,
      ],
      [
        'cp-weekend15',
        'WEEKEND15',
        '15% Golden Showtime Deal',
        'Save 15% up to ₹150 across all IMAX and Dolby Atmos shows (min ₹200).',
        'percent',
        15,
        150,
        200,
        '2027-12-31',
        5,
        1,
      ],
    ] as const;

    for (const c of coupons) {
      insertCoupon.run(c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[7], c[8], c[9], c[10], now);
    }
  }

  // Upgrade 6 movies with newly cropped photographic posters if currently blank
  const posterUpdates: Array<[string, string]> = [
    ['sita-ramam', '/src/assets/images/posters/sita-ramam.jpg'],
    ['rrr', '/src/assets/images/posters/rrr.jpg'],
    ['interstellar', '/src/assets/images/posters/interstellar.jpg'],
    ['kantara', '/src/assets/images/posters/kantara.jpg'],
    ['3-idiots', '/src/assets/images/posters/3-idiots.jpg'],
    ['spider-man-no-way-home', '/src/assets/images/posters/spider-man-no-way-home.jpg'],
  ];
  const updatePosterStmt = db.prepare("UPDATE movies SET poster_url = ? WHERE id = ? AND poster_url = ''");
  for (const [id, url] of posterUpdates) {
    updatePosterStmt.run(url, id);
  }

  // Seed 19 Snacks & Beverages with real photography
  const snackCount = (db.prepare('SELECT COUNT(*) as c FROM snacks').get() as { c: number }).c;
  if (snackCount === 0) {
    const insertSnack = db.prepare(`
      INSERT INTO snacks (id, name, category, description, price, image_url, is_available, sort_order, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);

    const snacks: Array<[string, string, string, string, number, string, number]> = [
      // Popcorn
      ['sn-classic-popcorn', 'Classic Salted Popcorn', 'Popcorn', 'Lightly salted, crisp air-popped cinema kernels served warm in our signature tub.', 140, '/src/assets/images/snacks/classic-popcorn.jpg', 1],
      ['sn-butter-popcorn', 'Golden Butter Popcorn', 'Popcorn', 'Fluffy golden kernels tossed with rich clarified creamery butter and sea salt.', 170, '/src/assets/images/snacks/butter-popcorn.jpg', 2],
      ['sn-caramel-popcorn', 'Gourmet Caramel Popcorn', 'Popcorn', 'Hand-glazed crunchy amber caramel crunch popcorn crafted fresh in small batches.', 190, '/src/assets/images/snacks/caramel-popcorn.jpg', 3],
      ['sn-cheese-popcorn', 'Cheddar Cheese Popcorn', 'Popcorn', 'Savory popcorn dusted generously with aged golden cheddar cheese seasoning.', 190, '/src/assets/images/snacks/cheese-popcorn.jpg', 4],

      // Beverages
      ['sn-coca-cola', 'Coca-Cola (Chilled)', 'Beverages', 'Ice-cold classic Coca-Cola served over crystal ice in a 450ml cinema cup.', 110, '/src/assets/images/snacks/coca-cola.jpg', 5],
      ['sn-pepsi', 'Pepsi (Chilled)', 'Beverages', 'Crisp, refreshing chilled Pepsi cola with plenty of ice and straw.', 110, '/src/assets/images/snacks/pepsi.jpg', 6],
      ['sn-sprite', 'Sprite Lemon-Lime', 'Beverages', 'Sparkling clear lemon-lime soda garnished with fresh lime and chilled ice.', 110, '/src/assets/images/snacks/sprite.jpg', 7],
      ['sn-iced-tea', 'Peach & Lemon Iced Tea', 'Beverages', 'Brewed amber iced tea infused with bright citrus lemon and fresh mint leaves.', 130, '/src/assets/images/snacks/iced-tea.jpg', 8],
      ['sn-juice', 'Fresh Fruit Juice', 'Beverages', 'Chilled pressed golden orange and mango orchard juice with zero added preservatives.', 140, '/src/assets/images/snacks/juice.jpg', 9],
      ['sn-water', 'Chilled Mineral Water', 'Beverages', 'Pure chilled mountain spring mineral water served in a 750ml sealed bottle.', 60, '/src/assets/images/snacks/water.jpg', 10],

      // Quick Bites
      ['sn-french-fries', 'Crispy Salted French Fries', 'Quick Bites', 'Golden hand-cut potato fries crisped to perfection with house tomato dip.', 150, '/src/assets/images/snacks/french-fries.jpg', 11],
      ['sn-nachos-cheese', 'Nachos with Warm Cheese', 'Quick Bites', 'Crunchy corn tortilla chips layered with melted cheddar, salsa, and jalapeños.', 180, '/src/assets/images/snacks/nachos-cheese.jpg', 12],
      ['sn-veg-burger', 'Crispy Veg Burger', 'Quick Bites', 'Herb-spiced veggie patty with melted cheddar, crisp lettuce, and toasted brioche bun.', 190, '/src/assets/images/snacks/veg-burger.jpg', 13],
      ['sn-sandwiches', 'Grilled Club Sandwiches', 'Quick Bites', 'Triple-layered toasted café sandwich filled with farm veggies and melted cheese.', 170, '/src/assets/images/snacks/sandwiches.jpg', 14],
      ['sn-pizza-slice', 'Wood-Fired Pizza Slice', 'Quick Bites', 'Hand-stretched crust topped with rich tomato sauce, mozzarella, and fresh basil.', 160, '/src/assets/images/snacks/pizza-slice.jpg', 15],

      // Combos
      ['sn-couple-combo', 'Couple Cinema Combo', 'Combos', 'Two medium golden butter popcorn tubs paired with two chilled 450ml beverages.', 420, '/src/assets/images/snacks/couple-combo.jpg', 16],
      ['sn-family-combo', 'Family Feast Combo', 'Combos', 'Extra-large popcorn bucket, four chilled drinks, cheesy nachos, and crispy fries.', 750, '/src/assets/images/snacks/family-combo.jpg', 17],
      ['sn-popcorn-drink-combo', 'Popcorn & Drink Combo', 'Combos', 'One medium salted or butter popcorn tub served alongside one chilled cola.', 250, '/src/assets/images/snacks/popcorn-drink-combo.jpg', 18],
      ['sn-large-popcorn-combo', 'Large Popcorn Combo', 'Combos', 'Jumbo caramel & butter popcorn bucket paired with two chilled fountain drinks.', 460, '/src/assets/images/snacks/large-popcorn-combo.jpg', 19],
    ];

    for (const s of snacks) {
      insertSnack.run(s[0], s[1], s[2], s[3], s[4], s[5], s[6], now);
    }
  }
}
