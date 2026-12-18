// server.ts
import crypto3 from "node:crypto";
import fs5 from "node:fs";
import path5 from "node:path";
import dotenv from "dotenv";
import express from "express";

// server/auth.ts
import crypto from "node:crypto";
import fs2 from "node:fs";
import path2 from "node:path";

// server/db.ts
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
var DATA_DIR = process.env.DATA_DIR?.trim() ? path.resolve(process.env.DATA_DIR.trim()) : path.resolve(process.cwd(), "data");
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
var DB_PATH = path.join(DATA_DIR, "moviebook.db");
var db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");
function initDatabase() {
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
  const bookingCols = db.prepare("PRAGMA table_info(bookings)").all();
  const colNames = new Set(bookingCols.map((c) => c.name));
  if (!colNames.has("snack_items")) {
    db.exec("ALTER TABLE bookings ADD COLUMN snack_items TEXT NOT NULL DEFAULT '[]';");
  }
  if (!colNames.has("snacks_amount")) {
    db.exec("ALTER TABLE bookings ADD COLUMN snacks_amount REAL NOT NULL DEFAULT 0;");
  }
  const movieCols = db.prepare("PRAGMA table_info(movies)").all();
  const movieColNames = new Set(movieCols.map((c) => c.name));
  if (!movieColNames.has("tmdb_id")) {
    db.exec("ALTER TABLE movies ADD COLUMN tmdb_id TEXT NOT NULL DEFAULT '';");
  }
  if (!movieColNames.has("poster_source")) {
    db.exec("ALTER TABLE movies ADD COLUMN poster_source TEXT NOT NULL DEFAULT '';");
  }
  if (!movieColNames.has("poster_synced_at")) {
    db.exec("ALTER TABLE movies ADD COLUMN poster_synced_at TEXT NOT NULL DEFAULT '';");
  }
  seedInitialData();
  db.exec(
    "UPDATE movies SET poster_source = 'local' WHERE poster_url LIKE '/src/assets/%' AND poster_source = '';"
  );
}
var SEED_MOVIES = [
  // --- Featured 6 Now Showing (keeping the homepage's exact first 6 cards intact) ---
  {
    id: "kalki-2898-ad",
    title: "Kalki 2898 AD",
    language: "Telugu",
    genres: ["Sci-Fi", "Action"],
    duration: "3h 01m",
    rating: 4.8,
    releaseYear: 2024,
    releaseDate: "2024-06-27",
    status: "now_showing",
    isTrending: true,
    isTopRated: true,
    isPopular: true,
    certificate: "UA",
    director: "Nag Ashwin",
    synopsis: "Set in a fractured future desert citadel of Kasi, a reluctant bounty hunter is drawn into an ancient prophecy bridging fallen empires and humanity\u2019s final hope.",
    posterUrl: "/src/assets/images/poster_kalki_2898_1797323320395.jpg",
    trailerUrl: "https://www.youtube.com/watch?v=kQDd1AhGIHk",
    artworkVariant: "kalki",
    basePrice: 260,
    featuredOrder: 1
  },
  {
    id: "dune-part-two",
    title: "Dune: Part Two",
    language: "English",
    genres: ["Sci-Fi", "Adventure", "Action"],
    duration: "2h 46m",
    rating: 4.9,
    releaseYear: 2024,
    releaseDate: "2024-03-01",
    status: "now_showing",
    isTrending: true,
    isTopRated: true,
    isPopular: true,
    certificate: "UA",
    director: "Denis Villeneuve",
    synopsis: "Paul Atreides unites with Chani and the Fremen while seeking justice against the conspirators who destroyed his family on the sweeping sands of Arrakis.",
    posterUrl: "/src/assets/images/poster_dune_part_two_1797323319819.jpg",
    trailerUrl: "https://www.youtube.com/watch?v=Way9Dexny3w",
    artworkVariant: "dune",
    basePrice: 280,
    featuredOrder: 2
  },
  {
    id: "spider-man-no-way-home",
    title: "Spider-Man: No Way Home",
    language: "English",
    genres: ["Action", "Adventure", "Sci-Fi"],
    duration: "2h 28m",
    rating: 4.8,
    releaseYear: 2021,
    releaseDate: "2021-12-17",
    status: "now_showing",
    isTrending: true,
    isTopRated: true,
    isPopular: true,
    certificate: "UA",
    director: "Jon Watts",
    synopsis: "When a fractured spell opens golden gateways across realities, Peter Parker must confront formidable echoes from other worlds and redefine what it means to be a hero.",
    trailerUrl: "https://www.youtube.com/watch?v=JfVOs4VSpmA",
    artworkVariant: "spiderman",
    basePrice: 250,
    featuredOrder: 3
  },
  {
    id: "inside-out-2",
    title: "Inside Out 2",
    language: "English",
    genres: ["Animation", "Family", "Comedy"],
    duration: "1h 36m",
    rating: 4.7,
    releaseYear: 2024,
    releaseDate: "2024-06-14",
    status: "now_showing",
    isTrending: true,
    isTopRated: false,
    isPopular: true,
    certificate: "U",
    director: "Kelsey Mann",
    synopsis: "Joy, Sadness, Anger, Fear, and Disgust navigate a sudden renovation of Headquarters when Riley enters her teenage years and unforgettable new emotions arrive.",
    trailerUrl: "https://www.youtube.com/watch?v=LEjhY15eCx0",
    artworkVariant: "inside-out",
    basePrice: 220,
    featuredOrder: 4
  },
  {
    id: "oppenheimer",
    title: "Oppenheimer",
    language: "English",
    genres: ["Drama", "Thriller"],
    duration: "3h 00m",
    rating: 4.9,
    releaseYear: 2023,
    releaseDate: "2023-07-21",
    status: "now_showing",
    isTrending: false,
    isTopRated: true,
    isPopular: true,
    certificate: "A",
    director: "Christopher Nolan",
    synopsis: "An intimate portrait of theoretical physicist J. Robert Oppenheimer and the high-stakes race at Los Alamos that forever reshaped modern history.",
    posterUrl: "/src/assets/images/poster_oppenheimer_1797323321801.jpg",
    trailerUrl: "https://www.youtube.com/watch?v=uYPbbksJxIg",
    artworkVariant: "oppenheimer",
    basePrice: 280,
    featuredOrder: 5
  },
  {
    id: "barbie",
    title: "Barbie",
    language: "English",
    genres: ["Comedy", "Adventure"],
    duration: "1h 54m",
    rating: 4.6,
    releaseYear: 2023,
    releaseDate: "2023-07-21",
    status: "now_showing",
    isTrending: true,
    isTopRated: false,
    isPopular: true,
    certificate: "UA",
    director: "Greta Gerwig",
    synopsis: "Leaving behind a sun-soaked paradise of pastel perfection, Barbie and Ken embark on a witty, luminous journey of self-discovery into the real world.",
    posterUrl: "/src/assets/images/poster_barbie_1797323320924.jpg",
    trailerUrl: "https://www.youtube.com/watch?v=pBk4NYhWNMM",
    artworkVariant: "barbie",
    basePrice: 230,
    featuredOrder: 6
  },
  // --- Remaining Telugu Movies ---
  {
    id: "sita-ramam",
    title: "Sita Ramam",
    language: "Telugu",
    genres: ["Romance", "Drama"],
    duration: "2h 43m",
    rating: 4.9,
    releaseYear: 2022,
    releaseDate: "2022-08-05",
    status: "now_showing",
    isTrending: false,
    isTopRated: true,
    isPopular: true,
    certificate: "U",
    director: "Hanu Raghavapudi",
    synopsis: "An orphaned soldier stationed in Kashmir receives heartfelt letters from Sita Mahalakshmi, sparking a timeless love story uncovered twenty years later.",
    artworkVariant: "sita-ramam",
    basePrice: 220,
    featuredOrder: 7
  },
  {
    id: "akasham-lo-oka-tara",
    title: "Akasham Lo Oka Tara",
    language: "Telugu",
    genres: ["Drama", "Family"],
    duration: "2h 20m",
    rating: 4.5,
    releaseYear: 2026,
    releaseDate: "Release Date TBA",
    status: "upcoming_uncertain",
    isTrending: true,
    isTopRated: false,
    isPopular: false,
    certificate: "U",
    director: "Pavan Sadineni",
    synopsis: "An uplifting journey of dreams and determination beneath endless skies. Theatrical release schedule and advance bookings are yet to be officially confirmed.",
    artworkVariant: "akasham-tara",
    basePrice: 220,
    featuredOrder: 31
  },
  {
    id: "pushpa-2",
    title: "Pushpa 2: The Rule",
    language: "Telugu",
    genres: ["Action", "Drama", "Thriller"],
    duration: "3h 20m",
    rating: 4.7,
    releaseYear: 2024,
    releaseDate: "2024-12-05",
    status: "now_showing",
    isTrending: true,
    isTopRated: false,
    isPopular: true,
    certificate: "UA",
    director: "Sukumar",
    synopsis: "Pushpa Raj expands his red-sandalwood syndicate across borders while facing an unrelenting showdown with ruthless rivals and law enforcement.",
    artworkVariant: "pushpa-2",
    basePrice: 260,
    featuredOrder: 8
  },
  {
    id: "hi-nanna",
    title: "Hi Nanna",
    language: "Telugu",
    genres: ["Romance", "Drama", "Family"],
    duration: "2h 35m",
    rating: 4.8,
    releaseYear: 2023,
    releaseDate: "2023-12-07",
    status: "now_showing",
    isTrending: false,
    isTopRated: true,
    isPopular: true,
    certificate: "U",
    director: "Shouryuv",
    synopsis: "A doting single father and his six-year-old daughter meet a compassionate stranger whose gentle presence unlocks treasured memories of the past.",
    artworkVariant: "hi-nanna",
    basePrice: 210,
    featuredOrder: 9
  },
  {
    id: "jersey",
    title: "Jersey",
    language: "Telugu",
    genres: ["Drama", "Family"],
    duration: "2h 40m",
    rating: 4.9,
    releaseYear: 2019,
    releaseDate: "2019-04-19",
    status: "now_showing",
    isTrending: false,
    isTopRated: true,
    isPopular: true,
    certificate: "U",
    director: "Gowtam Tinnanuri",
    synopsis: "A gifted cricketer in his mid-thirties returns to the pitch against impossible odds to fulfill his young son\u2019s heartfelt wish for a national jersey.",
    artworkVariant: "jersey",
    basePrice: 200,
    featuredOrder: 10
  },
  {
    id: "eega",
    title: "Eega",
    language: "Telugu",
    genres: ["Action", "Sci-Fi", "Comedy"],
    duration: "2h 25m",
    rating: 4.7,
    releaseYear: 2012,
    releaseDate: "2012-07-06",
    status: "now_showing",
    isTrending: false,
    isTopRated: true,
    isPopular: false,
    certificate: "UA",
    director: "S. S. Rajamouli",
    synopsis: "Reincarnated as a tiny housefly, a young man uses wit and fearless ingenuity to protect his beloved from an arrogant tycoon.",
    artworkVariant: "eega",
    basePrice: 190,
    featuredOrder: 11
  },
  {
    id: "rrr",
    title: "RRR",
    language: "Telugu",
    genres: ["Action", "Adventure", "Drama"],
    duration: "3h 07m",
    rating: 4.9,
    releaseYear: 2022,
    releaseDate: "2022-03-25",
    status: "now_showing",
    isTrending: true,
    isTopRated: true,
    isPopular: true,
    certificate: "UA",
    director: "S. S. Rajamouli",
    synopsis: "Two legendary revolutionaries forge an unbreakable brotherhood in 1920s Delhi before confronting a brutal imperial regime.",
    artworkVariant: "rrr",
    basePrice: 260,
    featuredOrder: 12
  },
  // --- Hindi Movies ---
  {
    id: "dhurandhar",
    title: "Dhurandhar",
    language: "Hindi",
    genres: ["Action", "Thriller"],
    duration: "2h 35m",
    rating: 4.6,
    releaseYear: 2026,
    releaseDate: "Coming Soon \u2014 2026",
    status: "coming_soon",
    isTrending: true,
    isTopRated: false,
    isPopular: false,
    certificate: "UA",
    director: "Aditya Dhar",
    synopsis: "An intense covert espionage saga following operatives deep behind hostile lines. Official cinema showtimes open closer to theatrical premiere.",
    artworkVariant: "dhurandhar",
    basePrice: 250,
    featuredOrder: 32
  },
  {
    id: "3-idiots",
    title: "3 Idiots",
    language: "Hindi",
    genres: ["Comedy", "Drama"],
    duration: "2h 50m",
    rating: 4.9,
    releaseYear: 2009,
    releaseDate: "2009-12-25",
    status: "now_showing",
    isTrending: false,
    isTopRated: true,
    isPopular: true,
    certificate: "UA",
    director: "Rajkumar Hirani",
    synopsis: "Two friends embark on a heartfelt road trip across India to find their lost college companion who taught them to chase excellence over fear.",
    artworkVariant: "3-idiots",
    basePrice: 200,
    featuredOrder: 13
  },
  {
    id: "dangal",
    title: "Dangal",
    language: "Hindi",
    genres: ["Drama", "Action", "Family"],
    duration: "2h 41m",
    rating: 4.8,
    releaseYear: 2016,
    releaseDate: "2016-12-23",
    status: "now_showing",
    isTrending: false,
    isTopRated: true,
    isPopular: true,
    certificate: "U",
    director: "Nitesh Tiwari",
    synopsis: "Former wrestler Mahavir Singh Phogat trains his daughters Geeta and Babita to defy convention and claim historic Commonwealth gold.",
    artworkVariant: "dangal",
    basePrice: 210,
    featuredOrder: 14
  },
  {
    id: "jawan",
    title: "Jawan",
    language: "Hindi",
    genres: ["Action", "Thriller"],
    duration: "2h 49m",
    rating: 4.6,
    releaseYear: 2023,
    releaseDate: "2023-09-07",
    status: "now_showing",
    isTrending: true,
    isTopRated: false,
    isPopular: true,
    certificate: "UA",
    director: "Atlee",
    synopsis: "A prison warden leads a fearless squad of women to right systemic wrongs while confronting a ruthless arms dealer linked to his forgotten past.",
    artworkVariant: "jawan",
    basePrice: 250,
    featuredOrder: 15
  },
  {
    id: "chhaava",
    title: "Chhaava",
    language: "Hindi",
    genres: ["Action", "Drama"],
    duration: "2h 41m",
    rating: 4.7,
    releaseYear: 2025,
    releaseDate: "2025-02-14",
    status: "now_showing",
    isTrending: true,
    isTopRated: true,
    isPopular: true,
    certificate: "UA",
    director: "Laxman Utekar",
    synopsis: "An epic historical tribute chronicling the indomitable courage, military brilliance, and sacrifice of Chhatrapati Sambhaji Maharaj.",
    artworkVariant: "chhaava",
    basePrice: 260,
    featuredOrder: 16
  },
  {
    id: "stree-2",
    title: "Stree 2",
    language: "Hindi",
    genres: ["Horror", "Comedy"],
    duration: "2h 27m",
    rating: 4.6,
    releaseYear: 2024,
    releaseDate: "2024-08-15",
    status: "now_showing",
    isTrending: true,
    isTopRated: false,
    isPopular: true,
    certificate: "UA",
    director: "Amar Kaushik",
    synopsis: "When a terrifying headless entity known as Sarkata haunts the town of Chanderi, Vicky and his quirky gang must summon Stree to save everyone.",
    artworkVariant: "stree-2",
    basePrice: 230,
    featuredOrder: 17
  },
  // --- Tamil Movies ---
  {
    id: "maharaja",
    title: "Maharaja",
    language: "Tamil",
    genres: ["Thriller", "Drama"],
    duration: "2h 21m",
    rating: 4.8,
    releaseYear: 2024,
    releaseDate: "2024-06-14",
    status: "now_showing",
    isTrending: true,
    isTopRated: true,
    isPopular: true,
    certificate: "UA",
    director: "Nithilan Saminathan",
    synopsis: "A mild-mannered barber walks into a police station claiming his beloved iron dustbin \u201CLakshmi\u201D was stolen, setting off a razor-sharp mystery.",
    artworkVariant: "maharaja",
    basePrice: 220,
    featuredOrder: 18
  },
  {
    id: "vikram",
    title: "Vikram",
    language: "Tamil",
    genres: ["Action", "Thriller"],
    duration: "2h 55m",
    rating: 4.8,
    releaseYear: 2022,
    releaseDate: "2022-06-03",
    status: "now_showing",
    isTrending: true,
    isTopRated: true,
    isPopular: true,
    certificate: "UA",
    director: "Lokesh Kanagaraj",
    synopsis: "A special black-ops investigator tracks a masked vigilante group targeting corrupt officials and a sprawling narcotics cartel.",
    artworkVariant: "vikram",
    basePrice: 240,
    featuredOrder: 19
  },
  {
    id: "ninety-six",
    title: "96",
    language: "Tamil",
    genres: ["Romance", "Drama"],
    duration: "2h 38m",
    rating: 4.9,
    releaseYear: 2018,
    releaseDate: "2018-10-04",
    status: "now_showing",
    isTrending: false,
    isTopRated: true,
    isPopular: true,
    certificate: "U",
    director: "C. Prem Kumar",
    synopsis: "Twenty-two years after high school, two sweethearts reunite for one bittersweet night in Chennai, revisiting unspoken feelings and cherished memories.",
    artworkVariant: "ninety-six",
    basePrice: 200,
    featuredOrder: 20
  },
  {
    id: "leo",
    title: "Leo",
    language: "Tamil",
    genres: ["Action", "Thriller"],
    duration: "2h 44m",
    rating: 4.5,
    releaseYear: 2023,
    releaseDate: "2023-10-19",
    status: "now_showing",
    isTrending: true,
    isTopRated: false,
    isPopular: true,
    certificate: "UA",
    director: "Lokesh Kanagaraj",
    synopsis: "A peaceful caf\xE9 owner in Himachal Pradesh becomes a local hero overnight, drawing ruthless figures from a shadowy past right to his doorstep.",
    artworkVariant: "leo",
    basePrice: 240,
    featuredOrder: 21
  },
  {
    id: "amaran",
    title: "Amaran",
    language: "Tamil",
    genres: ["Action", "Drama"],
    duration: "2h 49m",
    rating: 4.8,
    releaseYear: 2024,
    releaseDate: "2024-10-31",
    status: "now_showing",
    isTrending: true,
    isTopRated: true,
    isPopular: true,
    certificate: "UA",
    director: "Rajkumar Periasamy",
    synopsis: "The inspiring true story of Major Mukund Varadarajan, celebrating his extraordinary valor in uniform and his enduring love story.",
    artworkVariant: "amaran",
    basePrice: 230,
    featuredOrder: 22
  },
  // --- Malayalam Movies ---
  {
    id: "premalu",
    title: "Premalu",
    language: "Malayalam",
    genres: ["Romance", "Comedy"],
    duration: "2h 36m",
    rating: 4.7,
    releaseYear: 2024,
    releaseDate: "2024-02-09",
    status: "now_showing",
    isTrending: true,
    isTopRated: false,
    isPopular: true,
    certificate: "U",
    director: "Girish A. D.",
    synopsis: "Moving to Hyderabad for GATE coaching, carefree Sachin falls head over heels for sharp-witted Reenu, leading to delightful comedic chaos.",
    artworkVariant: "premalu",
    basePrice: 210,
    featuredOrder: 23
  },
  {
    id: "manjummel-boys",
    title: "Manjummel Boys",
    language: "Malayalam",
    genres: ["Adventure", "Thriller", "Drama"],
    duration: "2h 15m",
    rating: 4.8,
    releaseYear: 2024,
    releaseDate: "2024-02-22",
    status: "now_showing",
    isTrending: true,
    isTopRated: true,
    isPopular: true,
    certificate: "U",
    director: "Chidambaram",
    synopsis: "A group of childhood friends from Kochi face the ultimate test of courage and loyalty when one of them falls into the treacherous Guna Caves.",
    artworkVariant: "manjummel",
    basePrice: 220,
    featuredOrder: 24
  },
  {
    id: "drishyam",
    title: "Drishyam",
    language: "Malayalam",
    genres: ["Thriller", "Drama"],
    duration: "2h 40m",
    rating: 4.9,
    releaseYear: 2013,
    releaseDate: "2013-12-19",
    status: "now_showing",
    isTrending: false,
    isTopRated: true,
    isPopular: true,
    certificate: "U",
    director: "Jeethu Joseph",
    synopsis: "Cable-TV operator Georgekutty uses every ounce of his cinema-honed wit to shield his family when an unforeseen tragedy threatens to tear them apart.",
    artworkVariant: "drishyam",
    basePrice: 200,
    featuredOrder: 25
  },
  {
    id: "bangalore-days",
    title: "Bangalore Days",
    language: "Malayalam",
    genres: ["Drama", "Romance", "Comedy"],
    duration: "2h 51m",
    rating: 4.8,
    releaseYear: 2014,
    releaseDate: "2014-05-30",
    status: "now_showing",
    isTrending: false,
    isTopRated: true,
    isPopular: true,
    certificate: "U",
    director: "Anjali Menon",
    synopsis: "Three spirited cousins move to Bengaluru, chasing dreams, heartbreak, racing bikes, and unforgettable moments of friendship.",
    artworkVariant: "bangalore-days",
    basePrice: 200,
    featuredOrder: 26
  },
  // --- Kannada Movies ---
  {
    id: "kantara",
    title: "Kantara",
    language: "Kannada",
    genres: ["Action", "Thriller", "Drama"],
    duration: "2h 28m",
    rating: 4.8,
    releaseYear: 2022,
    releaseDate: "2022-09-30",
    status: "now_showing",
    isTrending: true,
    isTopRated: true,
    isPopular: true,
    certificate: "UA",
    director: "Rishab Shetty",
    synopsis: "In a coastal Karnataka forest village, a fiery Kambala champion stands between ancestral folklore spirits and forces eyeing sacred land.",
    artworkVariant: "kantara",
    basePrice: 230,
    featuredOrder: 27
  },
  {
    id: "777-charlie",
    title: "777 Charlie",
    language: "Kannada",
    genres: ["Adventure", "Drama", "Family"],
    duration: "2h 44m",
    rating: 4.9,
    releaseYear: 2022,
    releaseDate: "2022-06-10",
    status: "now_showing",
    isTrending: false,
    isTopRated: true,
    isPopular: true,
    certificate: "UA",
    director: "Kiranraj K",
    synopsis: "A lonely factory worker\u2019s guarded world transforms forever when a spirited Labrador named Charlie bursts into his life on a Himalayan journey.",
    artworkVariant: "charlie-777",
    basePrice: 210,
    featuredOrder: 28
  },
  {
    id: "kgf-chapter-2",
    title: "KGF Chapter 2",
    language: "Kannada",
    genres: ["Action", "Drama"],
    duration: "2h 48m",
    rating: 4.7,
    releaseYear: 2022,
    releaseDate: "2022-04-14",
    status: "now_showing",
    isTrending: true,
    isTopRated: true,
    isPopular: true,
    certificate: "UA",
    director: "Prashanth Neel",
    synopsis: "Rocky establishes undisputed dominion over the blood-soaked Kolar Gold Fields while formidable enemies converge from every corner.",
    artworkVariant: "kgf-2",
    basePrice: 250,
    featuredOrder: 29
  },
  // --- Remaining English Movies ---
  {
    id: "interstellar",
    title: "Interstellar",
    language: "English",
    genres: ["Sci-Fi", "Adventure", "Drama"],
    duration: "2h 49m",
    rating: 4.9,
    releaseYear: 2014,
    releaseDate: "2014-11-07",
    status: "now_showing",
    isTrending: true,
    isTopRated: true,
    isPopular: true,
    certificate: "UA",
    director: "Christopher Nolan",
    synopsis: "With Earth facing ecological collapse, former pilot Cooper journeys through a distant wormhole in search of a habitable home for humanity.",
    artworkVariant: "interstellar",
    basePrice: 290,
    featuredOrder: 30
  },
  {
    id: "inception",
    title: "Inception",
    language: "English",
    genres: ["Sci-Fi", "Action", "Thriller"],
    duration: "2h 28m",
    rating: 4.9,
    releaseYear: 2010,
    releaseDate: "2010-07-16",
    status: "now_showing",
    isTrending: false,
    isTopRated: true,
    isPopular: true,
    certificate: "UA",
    director: "Christopher Nolan",
    synopsis: "Dom Cobb, a skilled thief who extracts secrets from the subconscious during dream states, is offered redemption through one impossible mission: inception.",
    artworkVariant: "inception",
    basePrice: 270,
    featuredOrder: 33
  }
];
function seedInitialData() {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const movieCount = db.prepare("SELECT COUNT(*) as c FROM movies").get().c;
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
        m.posterUrl ?? "",
        m.trailerUrl ?? "",
        m.artworkVariant,
        m.basePrice,
        m.featuredOrder,
        now
      );
    }
  }
  const theatreCount = db.prepare("SELECT COUNT(*) as c FROM theatres").get().c;
  if (theatreCount === 0) {
    const insertTheatre = db.prepare(`
      INSERT INTO theatres (id, name, location, distance, format, amenities, price_multiplier)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const theatres = [
      ["grand-velvet-imax", "Grand Velvet IMAX", "Banjara Hills Promenade", "1.8 km", "IMAX Laser & Dolby Atmos", ["Leather Recliners", "Caramel Popcorn Bar", "Valet Parking"], 1.15],
      ["royal-cocoa-cinema", "Royal Cocoa Picture Palace", "Jubilee Avenue", "3.2 km", "4K Laser Projection", ["Reserved Lounge", "Artisan Caf\xE9", "Wheelchair Access"], 1],
      ["caramel-plaza-multiplex", "Caramel Plaza Cineplex", "Indiranagar Central", "4.5 km", "Dolby Cinema & 70mm", ["Wide Aisles", "In-Seat Service", "Acoustic Hall"], 1.1],
      ["bijou-heritage-house", "The Bijou Gold House", "Heritage Square", "5.1 km", "Classic Digital & Atmos", ["Balcony Seating", "Vintage Caf\xE9", "Acoustic Wood Paneling"], 0.95]
    ];
    for (const t of theatres) {
      insertTheatre.run(t[0], t[1], t[2], t[3], t[4], JSON.stringify(t[5]), t[6]);
    }
  }
  const showtimeCount = db.prepare("SELECT COUNT(*) as c FROM showtimes").get().c;
  if (showtimeCount === 0) {
    const insertShow = db.prepare(`
      INSERT INTO showtimes (id, time, label, format, price_delta)
      VALUES (?, ?, ?, ?, ?)
    `);
    const shows = [
      ["st-1030", "10:30 AM", "Morning Matinee", "2D Classic", -30],
      ["st-1345", "01:45 PM", "Afternoon", "Dolby Atmos", 0],
      ["st-1715", "05:15 PM", "Golden Hour", "IMAX Laser", 40],
      ["st-2030", "08:30 PM", "Prime Evening", "IMAX Laser", 60],
      ["st-2300", "11:00 PM", "Late Night", "2D Classic", -10]
    ];
    for (const s of shows) {
      insertShow.run(s[0], s[1], s[2], s[3], s[4]);
    }
  }
  const couponCount = db.prepare("SELECT COUNT(*) as c FROM coupons").get().c;
  if (couponCount === 0) {
    const insertCoupon = db.prepare(`
      INSERT INTO coupons (
        id, code, title, description, discount_type, discount_value,
        max_discount, min_amount, expiry_date, max_uses_per_user, is_active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const coupons = [
      [
        "cp-first50",
        "FIRST50",
        "50% Off First Booking",
        "Enjoy 50% off up to \u20B9200 on your first cinema ticket booking (min \u20B9250).",
        "percent",
        50,
        200,
        250,
        "2027-12-31",
        1,
        1
      ],
      [
        "cp-movie20",
        "MOVIE20",
        "20% Cinema Classic",
        "Save 20% up to \u20B9180 on any booking above \u20B9300.",
        "percent",
        20,
        180,
        300,
        "2027-12-31",
        3,
        1
      ],
      [
        "cp-welcome100",
        "WELCOME100",
        "Flat \u20B9100 Instant Off",
        "Get \u20B9100 off on ticket orders of \u20B9350 or more.",
        "flat",
        100,
        100,
        350,
        "2027-12-31",
        1,
        1
      ],
      [
        "cp-weekend15",
        "WEEKEND15",
        "15% Golden Showtime Deal",
        "Save 15% up to \u20B9150 across all IMAX and Dolby Atmos shows (min \u20B9200).",
        "percent",
        15,
        150,
        200,
        "2027-12-31",
        5,
        1
      ]
    ];
    for (const c of coupons) {
      insertCoupon.run(c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[7], c[8], c[9], c[10], now);
    }
  }
  const posterUpdates = [
    ["sita-ramam", "/src/assets/images/posters/sita-ramam.jpg"],
    ["rrr", "/src/assets/images/posters/rrr.jpg"],
    ["interstellar", "/src/assets/images/posters/interstellar.jpg"],
    ["kantara", "/src/assets/images/posters/kantara.jpg"],
    ["3-idiots", "/src/assets/images/posters/3-idiots.jpg"],
    ["spider-man-no-way-home", "/src/assets/images/posters/spider-man-no-way-home.jpg"]
  ];
  const updatePosterStmt = db.prepare("UPDATE movies SET poster_url = ? WHERE id = ? AND poster_url = ''");
  for (const [id, url] of posterUpdates) {
    updatePosterStmt.run(url, id);
  }
  const snackCount = db.prepare("SELECT COUNT(*) as c FROM snacks").get().c;
  if (snackCount === 0) {
    const insertSnack = db.prepare(`
      INSERT INTO snacks (id, name, category, description, price, image_url, is_available, sort_order, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);
    const snacks = [
      // Popcorn
      ["sn-classic-popcorn", "Classic Salted Popcorn", "Popcorn", "Lightly salted, crisp air-popped cinema kernels served warm in our signature tub.", 140, "/src/assets/images/snacks/classic-popcorn.jpg", 1],
      ["sn-butter-popcorn", "Golden Butter Popcorn", "Popcorn", "Fluffy golden kernels tossed with rich clarified creamery butter and sea salt.", 170, "/src/assets/images/snacks/butter-popcorn.jpg", 2],
      ["sn-caramel-popcorn", "Gourmet Caramel Popcorn", "Popcorn", "Hand-glazed crunchy amber caramel crunch popcorn crafted fresh in small batches.", 190, "/src/assets/images/snacks/caramel-popcorn.jpg", 3],
      ["sn-cheese-popcorn", "Cheddar Cheese Popcorn", "Popcorn", "Savory popcorn dusted generously with aged golden cheddar cheese seasoning.", 190, "/src/assets/images/snacks/cheese-popcorn.jpg", 4],
      // Beverages
      ["sn-coca-cola", "Coca-Cola (Chilled)", "Beverages", "Ice-cold classic Coca-Cola served over crystal ice in a 450ml cinema cup.", 110, "/src/assets/images/snacks/coca-cola.jpg", 5],
      ["sn-pepsi", "Pepsi (Chilled)", "Beverages", "Crisp, refreshing chilled Pepsi cola with plenty of ice and straw.", 110, "/src/assets/images/snacks/pepsi.jpg", 6],
      ["sn-sprite", "Sprite Lemon-Lime", "Beverages", "Sparkling clear lemon-lime soda garnished with fresh lime and chilled ice.", 110, "/src/assets/images/snacks/sprite.jpg", 7],
      ["sn-iced-tea", "Peach & Lemon Iced Tea", "Beverages", "Brewed amber iced tea infused with bright citrus lemon and fresh mint leaves.", 130, "/src/assets/images/snacks/iced-tea.jpg", 8],
      ["sn-juice", "Fresh Fruit Juice", "Beverages", "Chilled pressed golden orange and mango orchard juice with zero added preservatives.", 140, "/src/assets/images/snacks/juice.jpg", 9],
      ["sn-water", "Chilled Mineral Water", "Beverages", "Pure chilled mountain spring mineral water served in a 750ml sealed bottle.", 60, "/src/assets/images/snacks/water.jpg", 10],
      // Quick Bites
      ["sn-french-fries", "Crispy Salted French Fries", "Quick Bites", "Golden hand-cut potato fries crisped to perfection with house tomato dip.", 150, "/src/assets/images/snacks/french-fries.jpg", 11],
      ["sn-nachos-cheese", "Nachos with Warm Cheese", "Quick Bites", "Crunchy corn tortilla chips layered with melted cheddar, salsa, and jalape\xF1os.", 180, "/src/assets/images/snacks/nachos-cheese.jpg", 12],
      ["sn-veg-burger", "Crispy Veg Burger", "Quick Bites", "Herb-spiced veggie patty with melted cheddar, crisp lettuce, and toasted brioche bun.", 190, "/src/assets/images/snacks/veg-burger.jpg", 13],
      ["sn-sandwiches", "Grilled Club Sandwiches", "Quick Bites", "Triple-layered toasted caf\xE9 sandwich filled with farm veggies and melted cheese.", 170, "/src/assets/images/snacks/sandwiches.jpg", 14],
      ["sn-pizza-slice", "Wood-Fired Pizza Slice", "Quick Bites", "Hand-stretched crust topped with rich tomato sauce, mozzarella, and fresh basil.", 160, "/src/assets/images/snacks/pizza-slice.jpg", 15],
      // Combos
      ["sn-couple-combo", "Couple Cinema Combo", "Combos", "Two medium golden butter popcorn tubs paired with two chilled 450ml beverages.", 420, "/src/assets/images/snacks/couple-combo.jpg", 16],
      ["sn-family-combo", "Family Feast Combo", "Combos", "Extra-large popcorn bucket, four chilled drinks, cheesy nachos, and crispy fries.", 750, "/src/assets/images/snacks/family-combo.jpg", 17],
      ["sn-popcorn-drink-combo", "Popcorn & Drink Combo", "Combos", "One medium salted or butter popcorn tub served alongside one chilled cola.", 250, "/src/assets/images/snacks/popcorn-drink-combo.jpg", 18],
      ["sn-large-popcorn-combo", "Large Popcorn Combo", "Combos", "Jumbo caramel & butter popcorn bucket paired with two chilled fountain drinks.", 460, "/src/assets/images/snacks/large-popcorn-combo.jpg", 19]
    ];
    for (const s of snacks) {
      insertSnack.run(s[0], s[1], s[2], s[3], s[4], s[5], s[6], now);
    }
  }
}

// server/auth.ts
function resolveSessionSecret() {
  const fromEnv = process.env.AUTH_SESSION_SECRET?.trim();
  if (fromEnv) return fromEnv;
  const secretFile = path2.join(DATA_DIR, ".session_secret");
  try {
    if (fs2.existsSync(secretFile)) {
      const existing = fs2.readFileSync(secretFile, "utf8").trim();
      if (existing.length >= 32) return existing;
    }
    const generated = crypto.randomBytes(32).toString("hex");
    fs2.writeFileSync(secretFile, generated, { encoding: "utf8", mode: 384 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString("hex");
  }
}
var SESSION_SECRET = resolveSessionSecret();
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}
function verifyPassword(password, stored) {
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}
function createSessionToken(user) {
  const payload = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    exp: Date.now() + 1e3 * 60 * 60 * 24 * 3
    // 3 days
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}
function verifySessionToken(token) {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto.createHmac("sha256", SESSION_SECRET).update(encoded).digest("base64url");
    const a = Buffer.from(sig, "utf8");
    const b = Buffer.from(expectedSig, "utf8");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!parsed.id || !parsed.role || parsed.exp < Date.now()) {
      return null;
    }
    return {
      id: parsed.id,
      name: parsed.name,
      email: parsed.email,
      role: parsed.role
    };
  } catch {
    return null;
  }
}
function getAdminEmail() {
  return (process.env.ADMIN_EMAIL?.trim() || "admin@moviebook.cinema").toLowerCase();
}
function isAdminConfigured() {
  const envPass = process.env.ADMIN_PASSWORD?.trim();
  if (envPass && envPass.length > 0) return true;
  const row = db.prepare("SELECT id FROM admin_config WHERE id = 1").get();
  return Boolean(row);
}
function verifyAdminCredentials(email, password) {
  const expectedEmail = getAdminEmail();
  if (email.trim().toLowerCase() !== expectedEmail) return false;
  const envPass = process.env.ADMIN_PASSWORD?.trim();
  if (envPass && envPass.length > 0) {
    const a = Buffer.from(password, "utf8");
    const b = Buffer.from(envPass, "utf8");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
  const row = db.prepare("SELECT password_hash FROM admin_config WHERE id = 1").get();
  if (!row) return false;
  return verifyPassword(password, row.password_hash);
}
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Authentication required. Please sign in." });
    return;
  }
  const token = authHeader.slice("Bearer ".length).trim();
  const user = verifySessionToken(token);
  if (!user) {
    res.status(401).json({ error: "Your session is invalid or expired. Please sign in again." });
    return;
  }
  if (user.role === "customer") {
    const dbUser = db.prepare("SELECT id, name, email, role, status FROM users WHERE id = ?").get(user.id);
    if (!dbUser || dbUser.status !== "active") {
      res.status(403).json({ error: "Account is inactive or unavailable." });
      return;
    }
    req.user = {
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      role: "customer"
    };
  } else {
    req.user = user;
  }
  next();
}
function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== "admin") {
    res.status(403).json({ error: "Admin authorization required." });
    return;
  }
  next();
}

// server/email.ts
import nodemailer from "nodemailer";
function escapeHtml(input) {
  return input.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}
function buildBookingEmailHtml(data) {
  const safeName = escapeHtml(data.customerName);
  const safeRef = escapeHtml(data.bookingRef);
  const safeMovie = escapeHtml(data.movieName);
  const safeLang = escapeHtml(data.movieLanguage);
  const safeTheatre = escapeHtml(data.theatreName);
  const safeLocation = escapeHtml(data.theatreLocation);
  const safeDate = escapeHtml(data.bookingDate);
  const safeShowtime = escapeHtml(data.showtime);
  const safeFormat = escapeHtml(data.format);
  const safeSeats = escapeHtml(data.selectedSeats.join(", "));
  const safePaymentStatus = escapeHtml(data.paymentStatus.toUpperCase());
  const safeMethod = escapeHtml(data.paymentMethod);
  const safePayRef = escapeHtml(data.paymentReference);
  const safeCoupon = data.couponCode ? ` (${escapeHtml(data.couponCode)})` : "";
  const snackItems = Array.isArray(data.snackItems) ? data.snackItems : [];
  const snacksAmount = Number(data.snacksAmount || 0);
  const snacksSectionHtml = snackItems.length > 0 ? `
        <div style="margin-top:16px;">
          <div style="font-size:12px;font-weight:bold;color:#8C521E;text-transform:uppercase;letter-spacing:1px;margin-bottom:8px;">
            Snacks &amp; Beverages Pre-Order
          </div>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="background-color:#F5EBD9;border:1px solid #D8C19F;border-radius:12px;font-size:13px;">
            ${snackItems.map(
    (item, idx) => `
              <tr>
                <td style="color:#2C1810;${idx < snackItems.length - 1 ? "border-bottom:1px solid #E5D4B7;" : ""}">
                  <strong>${escapeHtml(item.name)}</strong>
                  <span style="color:#6B4A35;font-size:12px;"> (${escapeHtml(item.category)}) &times; ${Number(item.quantity)}</span>
                </td>
                <td style="text-align:right;font-family:monospace;font-weight:bold;color:#2C1810;${idx < snackItems.length - 1 ? "border-bottom:1px solid #E5D4B7;" : ""}">
                  \u20B9${Number(item.subtotal).toFixed(2)}
                </td>
              </tr>`
  ).join("")}
          </table>
        </div>` : "";
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>MovieBook Ticket Confirmation - ${safeRef}</title>
</head>
<body style="margin:0;padding:24px;background-color:#F5EBD9;font-family:'Segoe UI',Arial,sans-serif;color:#2C1810;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;margin:0 auto;background-color:#FAF4E8;border:2px solid #C88A3B;border-radius:16px;overflow:hidden;">
    <tr>
      <td style="background-color:#26140C;padding:24px 28px;text-align:left;border-bottom:3px solid #C88A3B;">
        <div style="font-family:Georgia,serif;font-size:26px;font-weight:bold;color:#FAF4E8;">MovieBook</div>
        <div style="font-size:12px;color:#DFB16B;letter-spacing:1px;margin-top:4px;">BOOK &bull; WATCH &bull; ENJOY.</div>
      </td>
    </tr>
    <tr>
      <td style="padding:26px 28px;">
        <div style="font-size:12px;font-weight:bold;color:#8C521E;text-transform:uppercase;letter-spacing:1.2px;">Booking Confirmation</div>
        <h1 style="font-family:Georgia,serif;font-size:24px;margin:6px 0 10px 0;color:#2C1810;">Your Seats Are Confirmed, ${safeName}!</h1>
        <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#4A2E20;">
          Thank you for booking with MovieBook. Your payment has been verified and your cinema tickets are ready. Please present Booking ID <strong>${safeRef}</strong> at the theatre entrance.
        </p>

        <table role="presentation" width="100%" cellspacing="0" cellpadding="10" style="background-color:#F5EBD9;border:1px solid #D8C19F;border-radius:12px;font-size:13px;">
          <tr>
            <td style="color:#6B4A35;border-bottom:1px solid #E5D4B7;"><strong>Booking ID</strong></td>
            <td style="text-align:right;font-family:monospace;font-weight:bold;color:#2C1810;border-bottom:1px solid #E5D4B7;">${safeRef}</td>
          </tr>
          <tr>
            <td style="color:#6B4A35;border-bottom:1px solid #E5D4B7;"><strong>Customer Name</strong></td>
            <td style="text-align:right;font-weight:bold;color:#2C1810;border-bottom:1px solid #E5D4B7;">${safeName}</td>
          </tr>
          <tr>
            <td style="color:#6B4A35;border-bottom:1px solid #E5D4B7;"><strong>Movie Name</strong></td>
            <td style="text-align:right;font-weight:bold;color:#2C1810;border-bottom:1px solid #E5D4B7;">${safeMovie}</td>
          </tr>
          <tr>
            <td style="color:#6B4A35;border-bottom:1px solid #E5D4B7;"><strong>Movie Language</strong></td>
            <td style="text-align:right;color:#2C1810;border-bottom:1px solid #E5D4B7;">${safeLang}</td>
          </tr>
          <tr>
            <td style="color:#6B4A35;border-bottom:1px solid #E5D4B7;"><strong>Theatre Name</strong></td>
            <td style="text-align:right;color:#2C1810;border-bottom:1px solid #E5D4B7;">${safeTheatre} (${safeLocation})</td>
          </tr>
          <tr>
            <td style="color:#6B4A35;border-bottom:1px solid #E5D4B7;"><strong>Booking Date</strong></td>
            <td style="text-align:right;color:#2C1810;border-bottom:1px solid #E5D4B7;">${safeDate}</td>
          </tr>
          <tr>
            <td style="color:#6B4A35;border-bottom:1px solid #E5D4B7;"><strong>Showtime</strong></td>
            <td style="text-align:right;color:#2C1810;border-bottom:1px solid #E5D4B7;">${safeShowtime} (${safeFormat})</td>
          </tr>
          <tr>
            <td style="color:#6B4A35;border-bottom:1px solid #E5D4B7;"><strong>Selected Seats</strong></td>
            <td style="text-align:right;font-family:monospace;font-weight:bold;color:#8C521E;border-bottom:1px solid #E5D4B7;">${safeSeats}</td>
          </tr>
          <tr>
            <td style="color:#6B4A35;"><strong>Number of Tickets</strong></td>
            <td style="text-align:right;font-weight:bold;color:#2C1810;">${data.ticketCount}</td>
          </tr>
        </table>

        ${snacksSectionHtml}

        <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="margin-top:16px;background-color:#3A2014;color:#FAF4E8;border-radius:12px;font-size:13px;">
          <tr>
            <td style="color:#EAD8BE;">Tickets &amp; Convenience Fee (incl. fee \u20B9${data.convenienceFee.toFixed(2)})</td>
            <td style="text-align:right;font-family:monospace;">\u20B9${(data.originalAmount + data.convenienceFee).toFixed(2)}</td>
          </tr>
          ${snacksAmount > 0 ? `
          <tr>
            <td style="color:#EAD8BE;">Snacks &amp; Beverages Subtotal</td>
            <td style="text-align:right;font-family:monospace;">\u20B9${snacksAmount.toFixed(2)}</td>
          </tr>` : ""}
          <tr>
            <td style="color:#DFB16B;">Discount Applied${safeCoupon}</td>
            <td style="text-align:right;font-family:monospace;color:#DFB16B;">-\u20B9${data.discountApplied.toFixed(2)}</td>
          </tr>
          <tr>
            <td style="font-size:15px;font-weight:bold;border-top:1px solid #5C3622;padding-top:10px;">Final Amount Paid</td>
            <td style="text-align:right;font-family:monospace;font-size:16px;font-weight:bold;color:#DFB16B;border-top:1px solid #5C3622;padding-top:10px;">\u20B9${data.finalAmount.toFixed(2)}</td>
          </tr>
          <tr>
            <td style="color:#EAD8BE;font-size:12px;">Payment Status (${safeMethod})</td>
            <td style="text-align:right;font-size:12px;font-weight:bold;color:#DFB16B;">${safePaymentStatus} &bull; ${safePayRef}</td>
          </tr>
        </table>

        <p style="margin:20px 0 0 0;font-size:12px;color:#6B4A35;text-align:center;">
          Arrive 15 minutes prior to showtime. Sit back, grab warm caramel popcorn, and enjoy the show!
        </p>
      </td>
    </tr>
    <tr>
      <td style="background-color:#26140C;padding:14px 28px;text-align:center;font-size:11px;color:#D9B98A;">
        &copy; ${(/* @__PURE__ */ new Date()).getFullYear()} MovieBook Cinema &bull; Automated Ticket Confirmation
      </td>
    </tr>
  </table>
</body>
</html>`;
}
function createTransporter() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  if (host && user && pass) {
    return {
      mode: "smtp",
      transporter: nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass }
      })
    };
  }
  return {
    mode: "preview",
    transporter: nodemailer.createTransport({
      jsonTransport: true
    })
  };
}
async function sendBookingConfirmationEmail(payload) {
  const html = buildBookingEmailHtml(payload);
  const { mode, transporter } = createTransporter();
  const from = process.env.SMTP_FROM?.trim() || "MovieBook Cinema <bookings@moviebook.cinema>";
  try {
    await transporter.sendMail({
      from,
      to: payload.customerEmail,
      subject: `Booking Confirmed: ${payload.movieName} (${payload.bookingRef})`,
      html
    });
    return { sent: true, mode, html };
  } catch (err) {
    console.error("Email dispatch error:", err);
    return { sent: false, mode, html };
  }
}
async function sendPasswordResetEmail(toEmail, name, resetCode) {
  const { mode, transporter } = createTransporter();
  const from = process.env.SMTP_FROM?.trim() || "MovieBook Cinema <bookings@moviebook.cinema>";
  const html = `
    <div style="background:#F5EBD9;padding:24px;font-family:Arial,sans-serif;color:#2C1810;">
      <div style="max-width:480px;margin:0 auto;background:#FAF4E8;border:2px solid #C88A3B;border-radius:12px;padding:24px;">
        <h2 style="font-family:Georgia,serif;margin-top:0;color:#26140C;">MovieBook Password Reset</h2>
        <p>Hello ${escapeHtml(name)},</p>
        <p>Use the verification code below to reset your MovieBook account password. It expires in 15 minutes.</p>
        <div style="font-family:monospace;font-size:24px;font-weight:bold;letter-spacing:4px;background:#26140C;color:#DFB16B;padding:12px 18px;border-radius:8px;text-align:center;margin:16px 0;">
          ${escapeHtml(resetCode)}
        </div>
        <p style="font-size:12px;color:#6B4A35;">If you did not request this reset, you can safely ignore this message.</p>
      </div>
    </div>
  `;
  try {
    await transporter.sendMail({
      from,
      to: toEmail,
      subject: "MovieBook Password Reset Code",
      html
    });
    return { sent: true, mode };
  } catch (err) {
    console.error("Reset email error:", err);
    return { sent: false, mode };
  }
}

// server/payment.ts
import crypto2 from "node:crypto";
import fs3 from "node:fs";
import path3 from "node:path";
function resolveSandboxHmacKey() {
  const fromEnv = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (fromEnv) return fromEnv;
  const secretFile = path3.join(DATA_DIR, ".sandbox_hmac_key");
  try {
    if (fs3.existsSync(secretFile)) {
      const existing = fs3.readFileSync(secretFile, "utf8").trim();
      if (existing.length >= 32) return existing;
    }
    const generated = crypto2.randomBytes(32).toString("hex");
    fs3.writeFileSync(secretFile, generated, { encoding: "utf8", mode: 384 });
    return generated;
  } catch {
    return crypto2.randomBytes(32).toString("hex");
  }
}
var SANDBOX_HMAC_KEY = resolveSandboxHmacKey();
async function createPaymentOrder(bookingRef, finalAmountInr) {
  const amountPaise = Math.max(100, Math.round(finalAmountInr * 100));
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (keyId && keySecret) {
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const resp = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: "INR",
        receipt: bookingRef,
        payment_capture: 1
      })
    });
    if (resp.ok) {
      const data = await resp.json();
      return {
        orderId: data.id,
        amountPaise: data.amount,
        currency: "INR",
        mode: "razorpay_test",
        keyId
      };
    }
  }
  const orderId = `order_sbx_${crypto2.randomBytes(8).toString("hex")}`;
  const sandboxToken = crypto2.createHmac("sha256", SANDBOX_HMAC_KEY).update(`${orderId}|${bookingRef}|${amountPaise}`).digest("hex");
  return {
    orderId,
    amountPaise,
    currency: "INR",
    mode: "sandbox",
    sandboxToken
  };
}
function verifyRazorpayOrSandboxPayment(params) {
  if (params.mode === "razorpay_test") {
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!keySecret) return false;
    const expected = crypto2.createHmac("sha256", keySecret).update(`${params.orderId}|${params.paymentId}`).digest("hex");
    const a2 = Buffer.from(params.signature, "utf8");
    const b2 = Buffer.from(expected, "utf8");
    return a2.length === b2.length && crypto2.timingSafeEqual(a2, b2);
  }
  const expectedToken = crypto2.createHmac("sha256", SANDBOX_HMAC_KEY).update(`${params.orderId}|${params.bookingRef}|${params.amountPaise}`).digest("hex");
  if (!params.sandboxToken) return false;
  const a = Buffer.from(params.sandboxToken, "utf8");
  const b = Buffer.from(expectedToken, "utf8");
  return a.length === b.length && crypto2.timingSafeEqual(a, b) && params.paymentId.startsWith("pay_sbx_");
}

// server/posters.ts
import fs4 from "node:fs";
import path4 from "node:path";
var POSTERS_DIR = path4.join(DATA_DIR, "posters");
if (!fs4.existsSync(POSTERS_DIR)) {
  fs4.mkdirSync(POSTERS_DIR, { recursive: true });
}
var LANG_TO_ISO = {
  Telugu: "te",
  Hindi: "hi",
  Tamil: "ta",
  Malayalam: "ml",
  Kannada: "kn",
  English: "en"
};
var LANG_TO_WIKI_HOST = {
  Telugu: "te.wikipedia.org",
  Hindi: "hi.wikipedia.org",
  Tamil: "ta.wikipedia.org",
  Malayalam: "ml.wikipedia.org",
  Kannada: "kn.wikipedia.org",
  English: "en.wikipedia.org"
};
var TRUSTED_IMAGE_HOSTS = /* @__PURE__ */ new Set([
  "image.tmdb.org",
  "upload.wikimedia.org",
  "thumb.wikimedia.org"
]);
var TITLE_ALIASES = {
  "akasham lo oka tara": ["Aakasamlo Oka Tara", "Aakasam Lo Oka Tara", "Akashamlo Oka Tara"],
  "pushpa 2: the rule": ["Pushpa 2: The Rule", "Pushpa: The Rule - Part 2"],
  "kgf chapter 2": ["KGF: Chapter 2", "K.G.F: Chapter 2"],
  "96": ["'96", "96 film"]
};
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function normalizeTitle(str) {
  return str.toLowerCase().replace(/['’":\-–—.,!?]/g, " ").replace(/\s+/g, " ").trim();
}
function transliterateNormalize(str) {
  return normalizeTitle(str).replace(/aa/g, "a").replace(/ee/g, "i").replace(/oo/g, "u").replace(/sh/g, "s").replace(/\s+/g, "");
}
function isTmdbConfigured() {
  return Boolean(process.env.TMDB_READ_TOKEN?.trim() || process.env.TMDB_API_KEY?.trim());
}
function getPosterProviderStatus() {
  return {
    tmdbConfigured: isTmdbConfigured(),
    fallbackProvider: "Wikipedia & Wikimedia Film Index"
  };
}
async function fetchWithRateLimitRetry(url, options = {}, maxAttempts = 3) {
  let attempt = 0;
  let lastResponse = null;
  while (attempt < maxAttempts) {
    attempt += 1;
    const res = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(12e3)
    });
    lastResponse = res;
    if (res.status === 429 || res.status === 503) {
      const retryAfterSec = Number(res.headers.get("retry-after") || "0");
      const waitMs = retryAfterSec > 0 ? Math.min(retryAfterSec * 1e3, 6e3) : 750 * attempt;
      await sleep(waitMs);
      continue;
    }
    return res;
  }
  return lastResponse;
}
async function searchTmdbForMovie(movie) {
  const readToken = process.env.TMDB_READ_TOKEN?.trim();
  const apiKey = process.env.TMDB_API_KEY?.trim();
  if (!readToken && !apiKey) return null;
  const targetIso = LANG_TO_ISO[movie.language] || "en";
  const titleNorm = normalizeTitle(movie.title);
  const titleTranslit = transliterateNormalize(movie.title);
  const aliases = [movie.title, ...TITLE_ALIASES[movie.title.toLowerCase()] || []];
  const candidates = [];
  for (const queryTitle of aliases) {
    for (const useYear of [true, false]) {
      const url = new URL("https://api.themoviedb.org/3/search/movie");
      url.searchParams.set("query", queryTitle);
      url.searchParams.set("include_adult", "false");
      if (useYear && movie.releaseYear > 1950) {
        url.searchParams.set("primary_release_year", String(movie.releaseYear));
      }
      if (!readToken && apiKey) {
        url.searchParams.set("api_key", apiKey);
      }
      const headers = {
        Accept: "application/json",
        "User-Agent": "MovieBook/1.0 (bookings@moviebook.cinema)"
      };
      if (readToken) {
        headers.Authorization = `Bearer ${readToken}`;
      }
      const res = await fetchWithRateLimitRetry(url.toString(), { headers });
      if (!res.ok) continue;
      const data = await res.json();
      for (const item of data.results || []) {
        if (!item.poster_path) continue;
        let score = 0;
        const itemTitle = normalizeTitle(item.title || "");
        const itemOrig = normalizeTitle(item.original_title || "");
        const itemTranslit = transliterateNormalize(item.title || "");
        if (itemTitle === titleNorm || itemOrig === titleNorm) score += 60;
        else if (itemTranslit === titleTranslit) score += 50;
        else if (itemTitle.includes(titleNorm) || titleNorm.includes(itemTitle)) score += 30;
        else continue;
        const itemYear = Number((item.release_date || "").slice(0, 4));
        if (itemYear === movie.releaseYear) score += 35;
        else if (itemYear && Math.abs(itemYear - movie.releaseYear) <= 1) score += 20;
        else if (itemYear && Math.abs(itemYear - movie.releaseYear) > 3) score -= 25;
        if (item.original_language === targetIso) score += 25;
        score += Math.min(10, Math.round((item.popularity || 0) / 20));
        candidates.push({ item, score });
      }
      if (candidates.some((c) => c.score >= 90)) break;
    }
    if (candidates.some((c) => c.score >= 90)) break;
  }
  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  if (!best || best.score < 40 || !best.item.poster_path) {
    return null;
  }
  const posterPath = best.item.poster_path.startsWith("/") ? best.item.poster_path : `/${best.item.poster_path}`;
  return {
    posterUrl: `https://image.tmdb.org/t/p/w500${posterPath}`,
    source: "tmdb",
    matchedTitle: `${best.item.title} (${(best.item.release_date || "").slice(0, 4) || movie.releaseYear})`,
    tmdbId: String(best.item.id)
  };
}
function scoreWikiPage(page, movie) {
  const pageTitle = page.title || "";
  const pageTitleLower = pageTitle.toLowerCase();
  const extractLower = (page.extract || "").toLowerCase();
  if (pageTitleLower.includes("soundtrack") || pageTitleLower.includes("discography") || pageTitleLower.includes("filmography") || pageTitleLower.startsWith("list of ")) {
    return -100;
  }
  const image = page.thumbnail?.source || page.original?.source;
  if (!image) return -100;
  const imgLower = image.toLowerCase();
  if (imgLower.endsWith(".svg") || imgLower.includes("logo") || imgLower.includes("cropped")) {
    return -50;
  }
  const cleanPageTitle = pageTitle.replace(/\s*\([^)]*\)\s*/g, "").trim();
  const normMovie = normalizeTitle(movie.title);
  const normPage = normalizeTitle(cleanPageTitle);
  const translitMovie = transliterateNormalize(movie.title);
  const translitPage = transliterateNormalize(cleanPageTitle);
  const aliases = [movie.title, ...TITLE_ALIASES[movie.title.toLowerCase()] || []];
  const aliasMatch = aliases.some(
    (a) => normalizeTitle(a) === normPage || transliterateNormalize(a) === translitPage
  );
  let score = 0;
  if (normPage === normMovie || aliasMatch) {
    score += 65;
  } else if (translitPage === translitMovie) {
    score += 55;
  } else {
    const basePart = normalizeTitle(movie.title.split(":")[0]);
    if (basePart && normPage.includes(basePart)) {
      score += 25;
    } else {
      return -100;
    }
  }
  const combinedText = `${pageTitleLower} ${extractLower}`;
  if (combinedText.includes("film") || combinedText.includes("directed by") || combinedText.includes("cinema") || combinedText.includes("movie")) {
    score += 25;
  } else {
    return -100;
  }
  if (combinedText.includes(String(movie.releaseYear))) {
    score += 25;
  } else if (combinedText.includes(String(movie.releaseYear - 1)) || combinedText.includes(String(movie.releaseYear + 1))) {
    score += 12;
  }
  if (combinedText.includes(movie.language.toLowerCase())) {
    score += 15;
  }
  if (movie.director && extractLower.includes(movie.director.toLowerCase().split(" ")[0])) {
    score += 15;
  }
  if (imgLower.includes("/wikipedia/en/")) {
    score += 15;
  }
  return score;
}
async function searchWikipediaForMovie(movie) {
  const aliases = Array.from(
    /* @__PURE__ */ new Set([movie.title, ...TITLE_ALIASES[movie.title.toLowerCase()] || []])
  );
  const exactCandidates = [];
  for (const t of aliases) {
    exactCandidates.push(
      `${t} (${movie.releaseYear} film)`,
      `${t} (${movie.releaseYear} ${movie.language} film)`,
      `${t} (${movie.language} film)`,
      `${t} (film)`,
      t.replace(":", " \u2013"),
      t
    );
  }
  let best = null;
  const headers = { "User-Agent": "MovieBook/1.0 (bookings@moviebook.cinema)" };
  for (let i = 0; i < exactCandidates.length; i += 4) {
    const batch = exactCandidates.slice(i, i + 4);
    const url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(batch.join("|"))}&redirects=1&prop=pageimages|extracts&exintro=1&explaintext=1&exsentences=3&piprop=thumbnail|original&pilicense=any&pithumbsize=500&format=json`;
    const res = await fetchWithRateLimitRetry(url, { headers });
    if (!res.ok) continue;
    const json = await res.json();
    for (const page of Object.values(json.query?.pages || {})) {
      if (page.missing !== void 0) continue;
      const score = scoreWikiPage(page, movie);
      const imageUrl = (page.thumbnail?.source || page.original?.source || "").split("?")[0];
      if (score > 0 && imageUrl && (!best || score > best.score)) {
        best = { score, page, imageUrl };
      }
    }
    if (best && best.score >= 110) break;
  }
  if (!best || best.score < 70) {
    const wikiHosts = Array.from(
      /* @__PURE__ */ new Set(["en.wikipedia.org", LANG_TO_WIKI_HOST[movie.language] || "en.wikipedia.org"])
    );
    const searchTerms = [
      ...aliases.map((t) => `${t} ${movie.releaseYear} ${movie.language} film`),
      ...aliases.map((t) => `${t} ${movie.director || ""} film`.trim()),
      ...aliases.map((t) => `${t} ${movie.releaseYear} film`)
    ];
    for (const host of wikiHosts) {
      for (const term of searchTerms) {
        const url = `https://${host}/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(term)}&gsrlimit=5&prop=pageimages|extracts&exintro=1&explaintext=1&exsentences=3&piprop=thumbnail|original&pilicense=any&pithumbsize=500&format=json`;
        const res = await fetchWithRateLimitRetry(url, { headers });
        if (!res.ok) continue;
        const json = await res.json();
        const pages = Object.values(json.query?.pages || {}).sort(
          (a, b) => (a.index ?? 99) - (b.index ?? 99)
        );
        for (const page of pages) {
          const score = scoreWikiPage(page, movie);
          const imageUrl = (page.thumbnail?.source || page.original?.source || "").split("?")[0];
          if (score > 0 && imageUrl && (!best || score > best.score)) {
            best = { score, page, imageUrl };
          }
        }
        if (best && best.score >= 95) break;
      }
      if (best && best.score >= 95) break;
    }
  }
  if (!best) return null;
  return {
    posterUrl: best.imageUrl,
    source: "wikipedia",
    matchedTitle: best.page.title
  };
}
async function findMoviePosterCandidate(movie) {
  const tmdbMatch = await searchTmdbForMovie(movie);
  if (tmdbMatch) return tmdbMatch;
  return searchWikipediaForMovie(movie);
}
function isTrustedExternalImageUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" && TRUSTED_IMAGE_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}
async function downloadAndCachePoster(movieId, externalUrl) {
  if (!isTrustedExternalImageUrl(externalUrl)) {
    throw new Error("Untrusted external poster host.");
  }
  const res = await fetchWithRateLimitRetry(externalUrl, {
    headers: {
      "User-Agent": "MovieBook/1.0 (bookings@moviebook.cinema)",
      Accept: "image/*"
    }
  });
  if (!res.ok) {
    throw new Error(`Image server returned HTTP ${res.status}`);
  }
  const contentType = (res.headers.get("content-type") || "").toLowerCase();
  if (!contentType.startsWith("image/")) {
    throw new Error(`Expected image response but received ${contentType || "unknown"}`);
  }
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length < 1500) {
    throw new Error("Downloaded image payload is empty or invalid.");
  }
  const ext = contentType.includes("png") ? "png" : contentType.includes("webp") ? "webp" : "jpg";
  const safeId = movieId.replace(/[^a-zA-Z0-9_-]/g, "");
  const filename = `${safeId}.${ext}`;
  const targetPath = path4.resolve(POSTERS_DIR, filename);
  if (!targetPath.startsWith(POSTERS_DIR + path4.sep)) {
    throw new Error("Invalid poster file destination.");
  }
  for (const oldExt of ["jpg", "jpeg", "png", "webp"]) {
    const oldFile = path4.resolve(POSTERS_DIR, `${safeId}.${oldExt}`);
    if (oldFile !== targetPath && fs4.existsSync(oldFile)) {
      fs4.unlinkSync(oldFile);
    }
  }
  fs4.writeFileSync(targetPath, buffer);
  return `/api/posters/${filename}`;
}
function saveUploadedPosterDataUri(movieId, dataUri) {
  const match = dataUri.match(/^data:image\/(png|jpeg|jpg|webp);base64,([a-zA-Z0-9+/=]+)$/);
  if (!match) {
    throw new Error("Invalid base64 image file.");
  }
  const ext = match[1] === "jpeg" ? "jpg" : match[1];
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length < 500 || buffer.length > 25e5) {
    throw new Error("Uploaded image must be between 500 bytes and 2.5 MB.");
  }
  const safeId = movieId.replace(/[^a-zA-Z0-9_-]/g, "");
  const filename = `${safeId}.${ext}`;
  const targetPath = path4.resolve(POSTERS_DIR, filename);
  if (!targetPath.startsWith(POSTERS_DIR + path4.sep)) {
    throw new Error("Invalid poster path.");
  }
  for (const oldExt of ["jpg", "jpeg", "png", "webp"]) {
    const oldFile = path4.resolve(POSTERS_DIR, `${safeId}.${oldExt}`);
    if (oldFile !== targetPath && fs4.existsSync(oldFile)) {
      fs4.unlinkSync(oldFile);
    }
  }
  fs4.writeFileSync(targetPath, buffer);
  return `/api/posters/${filename}`;
}
function isPosterFileHealthy(posterUrl) {
  if (!posterUrl) return false;
  if (posterUrl.startsWith("/api/posters/")) {
    const file = path4.basename(posterUrl);
    const resolved = path4.resolve(POSTERS_DIR, file);
    return resolved.startsWith(POSTERS_DIR + path4.sep) && fs4.existsSync(resolved);
  }
  if (posterUrl.startsWith("/src/assets/")) {
    const resolved = path4.resolve(process.cwd(), posterUrl.slice(1));
    return fs4.existsSync(resolved);
  }
  return posterUrl.startsWith("https://");
}
async function syncSingleMoviePoster(movieId, options = { apply: true }) {
  const row = db.prepare("SELECT id, title, language, release_year, director, poster_url FROM movies WHERE id = ?").get(movieId);
  if (!row) {
    throw new Error("Movie not found.");
  }
  const candidate = await findMoviePosterCandidate({
    title: row.title,
    releaseYear: row.release_year,
    language: row.language,
    director: row.director
  });
  if (!candidate) {
    throw new Error(`No verified poster match found for "${row.title}" (${row.release_year}).`);
  }
  if (options.apply === false) {
    return {
      candidate,
      savedPosterUrl: candidate.posterUrl
    };
  }
  let finalPosterUrl = candidate.posterUrl;
  if (candidate.source === "tmdb") {
    const check = await fetchWithRateLimitRetry(candidate.posterUrl, { method: "HEAD" });
    if (!check.ok) {
      finalPosterUrl = await downloadAndCachePoster(row.id, candidate.posterUrl);
    }
  } else {
    finalPosterUrl = await downloadAndCachePoster(row.id, candidate.posterUrl);
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  db.prepare(
    `UPDATE movies
     SET poster_url = ?, tmdb_id = ?, poster_source = ?, poster_synced_at = ?
     WHERE id = ?`
  ).run(finalPosterUrl, candidate.tmdbId || "", candidate.source, now, row.id);
  return {
    candidate,
    savedPosterUrl: finalPosterUrl
  };
}
var activeSyncPromise = null;
async function syncAllMoviePosters(options = {}) {
  if (activeSyncPromise && !options.force) {
    return activeSyncPromise;
  }
  const runner = async () => {
    const movies = db.prepare(
      "SELECT id, title, language, release_year, director, poster_url FROM movies ORDER BY featured_order ASC"
    ).all();
    const results = [];
    const seenSourceUrls = /* @__PURE__ */ new Set();
    let updated = 0;
    let skipped = 0;
    let failed = 0;
    for (const m of movies) {
      const healthy = isPosterFileHealthy(m.poster_url);
      if (!options.force && healthy) {
        skipped += 1;
        results.push({
          movieId: m.id,
          title: m.title,
          status: "skipped",
          posterUrl: m.poster_url
        });
        continue;
      }
      try {
        const candidate = await findMoviePosterCandidate({
          title: m.title,
          releaseYear: m.release_year,
          language: m.language,
          director: m.director
        });
        if (!candidate) {
          failed += 1;
          results.push({
            movieId: m.id,
            title: m.title,
            status: "failed",
            error: "No verified poster match returned by API."
          });
          continue;
        }
        if (seenSourceUrls.has(candidate.posterUrl)) {
          failed += 1;
          results.push({
            movieId: m.id,
            title: m.title,
            status: "failed",
            error: "Duplicate poster candidate rejected to preserve unique movie posters."
          });
          continue;
        }
        seenSourceUrls.add(candidate.posterUrl);
        let finalPosterUrl = candidate.posterUrl;
        if (candidate.source === "tmdb") {
          const headRes = await fetchWithRateLimitRetry(candidate.posterUrl, { method: "HEAD" });
          if (!headRes.ok) {
            finalPosterUrl = await downloadAndCachePoster(m.id, candidate.posterUrl);
          }
        } else {
          finalPosterUrl = await downloadAndCachePoster(m.id, candidate.posterUrl);
        }
        const now = (/* @__PURE__ */ new Date()).toISOString();
        db.prepare(
          `UPDATE movies
           SET poster_url = ?, tmdb_id = ?, poster_source = ?, poster_synced_at = ?
           WHERE id = ?`
        ).run(finalPosterUrl, candidate.tmdbId || "", candidate.source, now, m.id);
        updated += 1;
        results.push({
          movieId: m.id,
          title: m.title,
          status: "updated",
          posterUrl: finalPosterUrl,
          source: candidate.source,
          matchedTitle: candidate.matchedTitle
        });
        await sleep(180);
      } catch (err) {
        failed += 1;
        results.push({
          movieId: m.id,
          title: m.title,
          status: "failed",
          error: err instanceof Error ? err.message : "Poster sync failed."
        });
      }
    }
    return {
      total: movies.length,
      updated,
      skipped,
      failed,
      results
    };
  };
  activeSyncPromise = runner().finally(() => {
    activeSyncPromise = null;
  });
  return activeSyncPromise;
}

// server.ts
dotenv.config();
initDatabase();
var PORT = Number(process.env.PORT) || 3e3;
var ROWS = ["A", "B", "C", "D", "E", "F", "G"];
var COLS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
function getSeatTier(row) {
  if (row === "F" || row === "G") return { name: "VIP Recliner", extra: 120 };
  if (row === "C" || row === "D" || row === "E") return { name: "Executive", extra: 50 };
  return { name: "Classic", extra: 0 };
}
function getDeterministicOccupiedSeats(seedKey) {
  let hash = 0;
  for (let i = 0; i < seedKey.length; i++) {
    hash = hash * 31 + seedKey.charCodeAt(i) >>> 0;
  }
  const allSeats = [];
  for (const r of ROWS) {
    for (const c of COLS) {
      allSeats.push(`${r}${c}`);
    }
  }
  const count = 8 + hash % 8;
  const occupied = /* @__PURE__ */ new Set();
  for (let i = 0; i < count; i++) {
    hash = hash * 1664525 + 1013904223 >>> 0;
    occupied.add(allSeats[hash % allSeats.length]);
  }
  return Array.from(occupied);
}
function isSafePosterOrTrailerUrl(url, allowDataImage) {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("/src/assets/") || trimmed.startsWith("/api/posters/")) return true;
  if (allowDataImage && /^data:image\/(png|jpeg|jpg|webp);base64,[a-zA-Z0-9+/=]+$/.test(trimmed)) {
    return trimmed.length <= 28e5;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
function mapMovieRow(row) {
  return {
    id: row.id,
    title: row.title,
    language: row.language,
    genres: JSON.parse(row.genres),
    duration: row.duration,
    rating: Number(row.rating),
    releaseYear: row.release_year,
    releaseDate: row.release_date,
    status: row.status,
    isTrending: Boolean(row.is_trending),
    isTopRated: Boolean(row.is_top_rated),
    isPopular: Boolean(row.is_popular),
    certificate: row.certificate,
    director: row.director,
    synopsis: row.synopsis,
    posterUrl: row.poster_url || void 0,
    tmdbId: row.tmdb_id || void 0,
    posterSource: row.poster_source || void 0,
    posterSyncedAt: row.poster_synced_at || void 0,
    trailerUrl: row.trailer_url || void 0,
    artworkVariant: row.artwork_variant || void 0,
    basePrice: row.base_price,
    featuredOrder: row.featured_order
  };
}
var SNACK_CATEGORIES = ["Popcorn", "Beverages", "Quick Bites", "Combos"];
function mapSnackRow(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    description: row.description,
    price: Number(row.price),
    imageUrl: row.image_url,
    isAvailable: Boolean(row.is_available),
    sortOrder: row.sort_order
  };
}
function evaluateCouponForUser(codeRaw, orderAmount, userId) {
  const code = codeRaw.trim().toUpperCase();
  if (!code) {
    return { valid: false, error: "Please enter a coupon code." };
  }
  const coupon = db.prepare("SELECT * FROM coupons WHERE UPPER(code) = ?").get(code);
  if (!coupon) {
    return { valid: false, error: "Coupon code not found." };
  }
  if (!coupon.is_active) {
    return { valid: false, error: "This coupon is currently inactive." };
  }
  const todayIso = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
  if (coupon.expiry_date < todayIso) {
    return { valid: false, error: `Coupon ${coupon.code} expired on ${coupon.expiry_date}.` };
  }
  if (orderAmount < coupon.min_amount) {
    return {
      valid: false,
      error: `Minimum ticket subtotal of \u20B9${coupon.min_amount} required for ${coupon.code}.`
    };
  }
  const usedCountRow = db.prepare(
    `SELECT COUNT(*) as c FROM bookings
       WHERE user_id = ? AND UPPER(coupon_code) = ? AND booking_status = 'confirmed' AND payment_status = 'paid'`
  ).get(userId, code);
  if (usedCountRow.c >= coupon.max_uses_per_user) {
    return {
      valid: false,
      error: `You have already reached the usage limit (${coupon.max_uses_per_user}) for ${coupon.code}.`
    };
  }
  let discount = 0;
  if (coupon.discount_type === "percent") {
    discount = Math.round(orderAmount * coupon.discount_value / 100);
    if (coupon.max_discount > 0) {
      discount = Math.min(discount, coupon.max_discount);
    }
  } else {
    discount = Math.min(orderAmount, coupon.discount_value);
  }
  discount = Math.max(0, Number(discount.toFixed(2)));
  return {
    valid: true,
    coupon: {
      id: coupon.id,
      code: coupon.code,
      title: coupon.title,
      description: coupon.description,
      discountType: coupon.discount_type,
      discountValue: coupon.discount_value,
      maxDiscount: coupon.max_discount,
      minAmount: coupon.min_amount,
      expiryDate: coupon.expiry_date
    },
    discountAmount: discount
  };
}
async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "4mb" }));
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, status: "healthy", timestamp: (/* @__PURE__ */ new Date()).toISOString() });
  });
  app.get("/api/auth/admin-status", (_req, res) => {
    res.json({
      configured: isAdminConfigured(),
      adminEmailHint: getAdminEmail()
    });
  });
  app.post("/api/auth/register", (req, res) => {
    const { name, email, phone, password, confirmPassword } = req.body;
    if (!name?.trim() || !email?.trim() || !password) {
      res.status(400).json({ error: "Name, email, and password are required." });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: "Please enter a valid email address." });
      return;
    }
    if (cleanEmail === getAdminEmail()) {
      res.status(403).json({ error: "This email address is reserved and cannot be registered as a customer." });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: "Password must be at least 6 characters." });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: "Passwords do not match." });
      return;
    }
    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(cleanEmail);
    if (existing) {
      res.status(409).json({ error: "An account with this email already exists." });
      return;
    }
    const id = `usr_${crypto3.randomBytes(8).toString("hex")}`;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const passwordHash = hashPassword(password);
    db.prepare(
      `INSERT INTO users (id, name, email, phone, password_hash, role, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'customer', 'active', ?)`
    ).run(id, name.trim(), cleanEmail, (phone ?? "").trim(), passwordHash, now);
    const user = { id, name: name.trim(), email: cleanEmail, role: "customer" };
    const token = createSessionToken(user);
    res.status(201).json({ token, user: { ...user, phone: (phone ?? "").trim() } });
  });
  app.post("/api/auth/login", (req, res) => {
    const { email, password } = req.body;
    if (!email?.trim() || !password) {
      res.status(400).json({ error: "Email and password are required." });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (cleanEmail === getAdminEmail()) {
      res.status(403).json({ error: "Please sign in through the dedicated Admin Portal." });
      return;
    }
    const userRow = db.prepare("SELECT id, name, email, phone, password_hash, role, status FROM users WHERE email = ?").get(cleanEmail);
    if (!userRow || !verifyPassword(password, userRow.password_hash)) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }
    if (userRow.status !== "active") {
      res.status(403).json({ error: "Your account has been suspended. Please contact support." });
      return;
    }
    const user = {
      id: userRow.id,
      name: userRow.name,
      email: userRow.email,
      role: "customer"
    };
    const token = createSessionToken(user);
    res.json({ token, user: { ...user, phone: userRow.phone } });
  });
  app.post("/api/auth/admin/setup", (req, res) => {
    if (isAdminConfigured()) {
      res.status(403).json({ error: "Admin account is already configured." });
      return;
    }
    const { email, password, confirmPassword } = req.body;
    const expectedEmail = getAdminEmail();
    if (!email || email.trim().toLowerCase() !== expectedEmail) {
      res.status(400).json({ error: `Admin email must match configured email (${expectedEmail}).` });
      return;
    }
    if (!password || password.length < 8) {
      res.status(400).json({ error: "Admin password must be at least 8 characters." });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: "Passwords do not match." });
      return;
    }
    const hash = hashPassword(password);
    db.prepare(
      `INSERT INTO admin_config (id, email, password_hash, claimed_at)
       VALUES (1, ?, ?, ?)`
    ).run(expectedEmail, hash, (/* @__PURE__ */ new Date()).toISOString());
    const adminUser = {
      id: "admin-1",
      name: "Cinema Administrator",
      email: expectedEmail,
      role: "admin"
    };
    const token = createSessionToken(adminUser);
    res.status(201).json({ token, user: adminUser });
  });
  app.post("/api/auth/admin/login", (req, res) => {
    const { email, password } = req.body;
    if (!isAdminConfigured()) {
      res.status(409).json({ error: "Admin password is not configured yet. Complete first-time admin setup." });
      return;
    }
    if (!email?.trim() || !password) {
      res.status(400).json({ error: "Admin email and password are required." });
      return;
    }
    if (!verifyAdminCredentials(email, password)) {
      res.status(401).json({ error: "Invalid administrator credentials." });
      return;
    }
    const adminUser = {
      id: "admin-1",
      name: "Cinema Administrator",
      email: getAdminEmail(),
      role: "admin"
    };
    const token = createSessionToken(adminUser);
    res.json({ token, user: adminUser });
  });
  app.post("/api/auth/forgot-password", async (req, res) => {
    const { email } = req.body;
    if (!email?.trim()) {
      res.status(400).json({ error: "Please enter your registered email address." });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    const userRow = db.prepare("SELECT id, name, email FROM users WHERE email = ?").get(cleanEmail);
    if (!userRow) {
      res.json({
        message: "If an account matches that email, a 6-digit password reset code has been dispatched."
      });
      return;
    }
    const resetCode = String(crypto3.randomInt(1e5, 999999));
    const expiresAt = new Date(Date.now() + 15 * 60 * 1e3).toISOString();
    db.prepare(
      `INSERT INTO password_resets (id, user_id, email, reset_code, expires_at, used)
       VALUES (?, ?, ?, ?, ?, 0)`
    ).run(`rst_${crypto3.randomBytes(6).toString("hex")}`, userRow.id, cleanEmail, resetCode, expiresAt);
    const dispatch = await sendPasswordResetEmail(cleanEmail, userRow.name, resetCode);
    res.json({
      message: "A 6-digit password reset code has been sent to your email.",
      ...dispatch.mode === "preview" ? { previewCode: resetCode } : {}
    });
  });
  app.post("/api/auth/reset-password", (req, res) => {
    const { email, resetCode, newPassword, confirmPassword } = req.body;
    if (!email?.trim() || !resetCode?.trim() || !newPassword) {
      res.status(400).json({ error: "Email, reset code, and new password are required." });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ error: "New password must be at least 6 characters." });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: "Passwords do not match." });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    const resetRow = db.prepare(
      `SELECT id, user_id, expires_at FROM password_resets
         WHERE email = ? AND reset_code = ? AND used = 0
         ORDER BY expires_at DESC LIMIT 1`
    ).get(cleanEmail, resetCode.trim());
    if (!resetRow || resetRow.expires_at < (/* @__PURE__ */ new Date()).toISOString()) {
      res.status(400).json({ error: "Invalid or expired reset code." });
      return;
    }
    const hash = hashPassword(newPassword);
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hash, resetRow.user_id);
    db.prepare("UPDATE password_resets SET used = 1 WHERE id = ?").run(resetRow.id);
    res.json({ message: "Password updated successfully. You may now sign in." });
  });
  app.get("/api/auth/me", requireAuth, (req, res) => {
    if (!req.user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    if (req.user.role === "customer") {
      const row = db.prepare("SELECT id, name, email, phone, created_at FROM users WHERE id = ?").get(req.user.id);
      res.json({ user: row ? { ...row, role: "customer" } : req.user });
      return;
    }
    res.json({ user: req.user });
  });
  app.patch("/api/auth/profile", requireAuth, (req, res) => {
    if (!req.user || req.user.role !== "customer") {
      res.status(403).json({ error: "Customer account required." });
      return;
    }
    const { name, phone } = req.body;
    if (!name?.trim()) {
      res.status(400).json({ error: "Name is required." });
      return;
    }
    db.prepare("UPDATE users SET name = ?, phone = ? WHERE id = ?").run(
      name.trim(),
      (phone ?? "").trim(),
      req.user.id
    );
    res.json({
      user: {
        id: req.user.id,
        name: name.trim(),
        email: req.user.email,
        phone: (phone ?? "").trim(),
        role: "customer"
      }
    });
  });
  app.get("/api/posters/:filename", (req, res) => {
    const filename = String(req.params.filename || "");
    if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(filename)) {
      res.status(400).json({ error: "Invalid poster filename." });
      return;
    }
    const targetPath = path5.resolve(POSTERS_DIR, filename);
    if (!targetPath.startsWith(POSTERS_DIR + path5.sep) || !fs5.existsSync(targetPath)) {
      res.status(404).json({ error: "Poster not found." });
      return;
    }
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.sendFile(targetPath);
  });
  app.post("/api/movies/:id/retry-poster", async (req, res) => {
    const id = String(req.params.id || "");
    try {
      const result = await syncSingleMoviePoster(id, { apply: true });
      const updated = db.prepare("SELECT * FROM movies WHERE id = ?").get(id);
      res.json({
        posterUrl: result.savedPosterUrl,
        source: result.candidate.source,
        movie: mapMovieRow(updated)
      });
    } catch (err) {
      res.status(404).json({
        error: err instanceof Error ? err.message : "Unable to fetch poster."
      });
    }
  });
  app.get("/api/movies", (_req, res) => {
    const rows = db.prepare("SELECT * FROM movies ORDER BY featured_order ASC, created_at DESC").all();
    res.json({ movies: rows.map(mapMovieRow) });
  });
  app.get("/api/theatres", (_req, res) => {
    const rows = db.prepare("SELECT * FROM theatres").all();
    res.json({
      theatres: rows.map((t) => ({
        id: t.id,
        name: t.name,
        location: t.location,
        distance: t.distance,
        format: t.format,
        amenities: JSON.parse(t.amenities),
        priceMultiplier: t.price_multiplier
      }))
    });
  });
  app.get("/api/showtimes", (_req, res) => {
    const rows = db.prepare("SELECT * FROM showtimes").all();
    res.json({
      showtimes: rows.map((s) => ({
        id: s.id,
        time: s.time,
        label: s.label,
        format: s.format,
        priceDelta: s.price_delta
      }))
    });
  });
  app.get("/api/seats/occupied", (req, res) => {
    const { movieId, theatreId, dateIso, showtimeId } = req.query;
    if (!movieId || !theatreId || !dateIso || !showtimeId) {
      res.status(400).json({ error: "movieId, theatreId, dateIso, and showtimeId are required." });
      return;
    }
    const baseOccupied = getDeterministicOccupiedSeats(`${movieId}-${theatreId}-${dateIso}-${showtimeId}`);
    const dbLocked = db.prepare(
      `SELECT seat_id FROM seat_locks
         WHERE movie_id = ? AND theatre_id = ? AND date_iso = ? AND showtime_id = ?`
    ).all(movieId, theatreId, dateIso, showtimeId);
    const combined = Array.from(/* @__PURE__ */ new Set([...baseOccupied, ...dbLocked.map((r) => r.seat_id)]));
    res.json({ occupiedSeats: combined });
  });
  app.get("/api/coupons", (_req, res) => {
    const todayIso = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
    const rows = db.prepare("SELECT * FROM coupons WHERE is_active = 1 AND expiry_date >= ? ORDER BY min_amount ASC").all(todayIso);
    res.json({
      coupons: rows.map((c) => ({
        id: c.id,
        code: c.code,
        title: c.title,
        description: c.description,
        discountType: c.discount_type,
        discountValue: c.discount_value,
        maxDiscount: c.max_discount,
        minAmount: c.min_amount,
        expiryDate: c.expiry_date,
        maxUsesPerUser: c.max_uses_per_user
      }))
    });
  });
  app.get("/api/snacks", (_req, res) => {
    const rows = db.prepare("SELECT * FROM snacks WHERE is_available = 1 ORDER BY sort_order ASC, name ASC").all();
    res.json({ snacks: rows.map(mapSnackRow) });
  });
  app.post("/api/coupons/validate", requireAuth, (req, res) => {
    if (!req.user) {
      res.status(401).json({ error: "Please sign in to apply coupons." });
      return;
    }
    const { code, ticketSubtotal } = req.body;
    const subtotal = Number(ticketSubtotal || 0);
    if (!code || subtotal <= 0) {
      res.status(400).json({ error: "Valid coupon code and seat selection are required." });
      return;
    }
    const result = evaluateCouponForUser(code, subtotal, req.user.id);
    if (!result.valid) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({
      valid: true,
      coupon: result.coupon,
      discountAmount: result.discountAmount
    });
  });
  app.post("/api/bookings/initiate", requireAuth, async (req, res) => {
    if (!req.user || req.user.role !== "customer") {
      res.status(403).json({ error: "Please sign in with a customer account to book tickets." });
      return;
    }
    const {
      movieId,
      theatreId,
      dateIso,
      dateLabel,
      showtimeId,
      seats,
      snacks,
      couponCode,
      paymentMethod,
      paymentProvider,
      guestName,
      guestEmail,
      guestPhone
    } = req.body;
    if (!movieId || !theatreId || !dateIso || !dateLabel || !showtimeId || !Array.isArray(seats) || seats.length === 0) {
      res.status(400).json({ error: "Movie, theatre, date, showtime, and at least one seat are required." });
      return;
    }
    if (seats.length > 8) {
      res.status(400).json({ error: "Maximum 8 seats allowed per booking." });
      return;
    }
    if (!guestName?.trim() || !guestEmail?.trim() || !guestPhone?.trim()) {
      res.status(400).json({ error: "Guest name, email, and phone number are required." });
      return;
    }
    const movie = db.prepare("SELECT * FROM movies WHERE id = ?").get(movieId);
    if (!movie) {
      res.status(404).json({ error: "Selected movie not found." });
      return;
    }
    if (movie.status !== "now_showing") {
      res.status(400).json({ error: "Tickets are not yet open for this upcoming movie." });
      return;
    }
    const theatre = db.prepare("SELECT * FROM theatres WHERE id = ?").get(theatreId);
    const showtime = db.prepare("SELECT * FROM showtimes WHERE id = ?").get(showtimeId);
    if (!theatre || !showtime) {
      res.status(404).json({ error: "Selected theatre or showtime not found." });
      return;
    }
    const validSeatSet = /* @__PURE__ */ new Set();
    for (const r of ROWS) {
      for (const c of COLS) {
        validSeatSet.add(`${r}${c}`);
      }
    }
    const cleanSeats = Array.from(new Set(seats.map((s) => String(s).trim().toUpperCase())));
    if (cleanSeats.some((s) => !validSeatSet.has(s))) {
      res.status(400).json({ error: "Invalid seat selection." });
      return;
    }
    const snackItems = [];
    let snacksAmount = 0;
    if (Array.isArray(snacks) && snacks.length > 0) {
      const mergedQuantities = /* @__PURE__ */ new Map();
      for (const entry of snacks) {
        if (!entry || typeof entry.id !== "string") continue;
        const qty = Math.floor(Number(entry.quantity || 0));
        if (qty <= 0) continue;
        if (qty > 10) {
          res.status(400).json({ error: "Maximum quantity of 10 per snack item allowed." });
          return;
        }
        mergedQuantities.set(entry.id, Math.min(10, (mergedQuantities.get(entry.id) ?? 0) + qty));
      }
      const snackStmt = db.prepare("SELECT * FROM snacks WHERE id = ?");
      for (const [snackId, qty] of mergedQuantities.entries()) {
        const snackRow = snackStmt.get(snackId);
        if (!snackRow || !snackRow.is_available) {
          res.status(400).json({ error: "One or more selected snacks are currently unavailable." });
          return;
        }
        const unitPrice = Number(snackRow.price);
        const subtotal = Number((unitPrice * qty).toFixed(2));
        snacksAmount = Number((snacksAmount + subtotal).toFixed(2));
        snackItems.push({
          id: snackRow.id,
          name: snackRow.name,
          category: snackRow.category,
          price: unitPrice,
          quantity: qty,
          subtotal,
          imageUrl: snackRow.image_url
        });
      }
    }
    const basePerSeat = Math.max(
      120,
      Math.round((movie.base_price + showtime.price_delta) * theatre.price_multiplier)
    );
    let originalAmount = 0;
    const tierCounts = {};
    for (const s of cleanSeats) {
      const tier = getSeatTier(s[0]);
      originalAmount += basePerSeat + tier.extra;
      tierCounts[tier.name] = (tierCounts[tier.name] ?? 0) + 1;
    }
    const convenienceFee = Number((cleanSeats.length * 25).toFixed(2));
    const seatTierSummary = Object.entries(tierCounts).map(([name, count]) => `${count}\xD7 ${name}`).join(", ");
    let discountAmount = 0;
    let appliedCouponCode = "";
    if (couponCode?.trim()) {
      const couponEval = evaluateCouponForUser(couponCode, originalAmount, req.user.id);
      if (!couponEval.valid) {
        res.status(400).json({ error: couponEval.error });
        return;
      }
      discountAmount = couponEval.discountAmount;
      appliedCouponCode = couponEval.coupon.code;
    }
    const finalAmount = Math.max(
      1,
      Number((originalAmount + convenienceFee + snacksAmount - discountAmount).toFixed(2))
    );
    const bookingId = `bk_${crypto3.randomBytes(8).toString("hex")}`;
    const bookingRef = `MB-${crypto3.randomBytes(3).toString("hex").toUpperCase()}`;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const baselineOccupied = new Set(
      getDeterministicOccupiedSeats(`${movie.id}-${theatre.id}-${dateIso}-${showtime.id}`)
    );
    const conflictBase = cleanSeats.find((s) => baselineOccupied.has(s));
    if (conflictBase) {
      res.status(409).json({ error: `Seat ${conflictBase} is already occupied. Please select different seats.` });
      return;
    }
    try {
      db.exec("BEGIN IMMEDIATE;");
      const existingLockStmt = db.prepare(
        `SELECT seat_id FROM seat_locks
         WHERE movie_id = ? AND theatre_id = ? AND date_iso = ? AND showtime_id = ? AND seat_id = ?`
      );
      for (const seat of cleanSeats) {
        const locked = existingLockStmt.get(movie.id, theatre.id, dateIso, showtime.id, seat);
        if (locked) {
          db.exec("ROLLBACK;");
          res.status(409).json({
            error: `Seat ${seat} was just booked by another customer. Please choose another seat.`
          });
          return;
        }
      }
      db.prepare(
        `INSERT INTO bookings (
          id, booking_ref, user_id, movie_id, movie_title, movie_language,
          theatre_id, theatre_name, theatre_location, date_iso, date_label,
          showtime_id, showtime_time, format, seats, seat_count, seat_tier_summary,
          original_amount, convenience_fee, snack_items, snacks_amount, coupon_code, discount_amount, final_amount,
          payment_method, payment_provider, payment_reference, payment_status, booking_status,
          email_sent, email_html, guest_name, guest_email, guest_phone, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'pending', 'pending', 0, '', ?, ?, ?, ?)`
      ).run(
        bookingId,
        bookingRef,
        req.user.id,
        movie.id,
        movie.title,
        movie.language,
        theatre.id,
        theatre.name,
        theatre.location,
        dateIso,
        dateLabel,
        showtime.id,
        showtime.time,
        showtime.format,
        JSON.stringify(cleanSeats),
        cleanSeats.length,
        seatTierSummary,
        originalAmount,
        convenienceFee,
        JSON.stringify(snackItems),
        snacksAmount,
        appliedCouponCode,
        discountAmount,
        finalAmount,
        (paymentMethod ?? "UPI").trim(),
        (paymentProvider ?? "Razorpay Sandbox").trim(),
        guestName.trim(),
        guestEmail.trim(),
        guestPhone.trim(),
        now
      );
      const lockInsert = db.prepare(
        `INSERT INTO seat_locks (id, movie_id, theatre_id, date_iso, showtime_id, seat_id, booking_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const seat of cleanSeats) {
        lockInsert.run(
          `sl_${crypto3.randomBytes(6).toString("hex")}`,
          movie.id,
          theatre.id,
          dateIso,
          showtime.id,
          seat,
          bookingId,
          now
        );
      }
      db.exec("COMMIT;");
    } catch (err) {
      try {
        db.exec("ROLLBACK;");
      } catch {
      }
      console.error("Booking lock error:", err);
      res.status(409).json({ error: "Selected seat is unavailable. Please refresh seats and try again." });
      return;
    }
    const order = await createPaymentOrder(bookingRef, finalAmount);
    res.status(201).json({
      bookingId,
      bookingRef,
      order,
      pricing: {
        originalAmount,
        convenienceFee,
        snacksAmount,
        snackItems,
        discountAmount,
        finalAmount,
        couponCode: appliedCouponCode
      }
    });
  });
  app.post("/api/bookings/verify-payment", requireAuth, async (req, res) => {
    if (!req.user) {
      res.status(401).json({ error: "Authentication required." });
      return;
    }
    const {
      bookingId,
      mode,
      orderId,
      paymentId,
      signature,
      sandboxToken,
      paymentMethod,
      paymentProvider
    } = req.body;
    if (!bookingId || !mode || !orderId || !paymentId || !signature) {
      res.status(400).json({ error: "Incomplete payment verification payload." });
      return;
    }
    const booking = db.prepare("SELECT * FROM bookings WHERE id = ? AND user_id = ?").get(bookingId, req.user.id);
    if (!booking) {
      res.status(404).json({ error: "Booking record not found." });
      return;
    }
    if (booking.booking_status === "confirmed" && booking.payment_status === "paid") {
      res.json({
        verified: true,
        emailSent: Boolean(booking.email_sent),
        emailMode: "smtp",
        booking: {
          ...booking,
          seats: JSON.parse(String(booking.seats)),
          snack_items: JSON.parse(String(booking.snack_items || "[]"))
        }
      });
      return;
    }
    const amountPaise = Math.max(100, Math.round(Number(booking.final_amount) * 100));
    const verified = verifyRazorpayOrSandboxPayment({
      mode,
      orderId,
      paymentId,
      signature,
      bookingRef: String(booking.booking_ref),
      amountPaise,
      sandboxToken
    });
    if (!verified) {
      db.prepare("UPDATE bookings SET payment_status = 'failed' WHERE id = ?").run(bookingId);
      db.prepare("DELETE FROM seat_locks WHERE booking_id = ?").run(bookingId);
      res.status(400).json({ error: "Payment signature verification failed." });
      return;
    }
    const seatsArr = JSON.parse(String(booking.seats));
    const snackItemsArr = JSON.parse(String(booking.snack_items || "[]"));
    const snacksAmount = Number(booking.snacks_amount || 0);
    const finalMethod = (paymentMethod || String(booking.payment_method)).trim();
    const finalProvider = (paymentProvider || String(booking.payment_provider)).trim();
    const emailResult = await sendBookingConfirmationEmail({
      bookingRef: String(booking.booking_ref),
      customerName: String(booking.guest_name),
      customerEmail: String(booking.guest_email),
      movieName: String(booking.movie_title),
      movieLanguage: String(booking.movie_language),
      theatreName: String(booking.theatre_name),
      theatreLocation: String(booking.theatre_location),
      bookingDate: String(booking.date_label),
      showtime: String(booking.showtime_time),
      format: String(booking.format),
      selectedSeats: seatsArr,
      ticketCount: Number(booking.seat_count),
      originalAmount: Number(booking.original_amount),
      convenienceFee: Number(booking.convenience_fee),
      snackItems: snackItemsArr,
      snacksAmount,
      discountApplied: Number(booking.discount_amount),
      couponCode: String(booking.coupon_code || ""),
      finalAmount: Number(booking.final_amount),
      paymentStatus: "Paid",
      paymentMethod: `${finalMethod} (${finalProvider})`,
      paymentReference: paymentId
    });
    db.prepare(
      `UPDATE bookings
       SET payment_status = 'paid',
           booking_status = 'confirmed',
           payment_method = ?,
           payment_provider = ?,
           payment_reference = ?,
           email_sent = ?,
           email_html = ?
       WHERE id = ?`
    ).run(finalMethod, finalProvider, paymentId, emailResult.sent ? 1 : 0, emailResult.html, bookingId);
    const updated = db.prepare("SELECT * FROM bookings WHERE id = ?").get(bookingId);
    res.json({
      verified: true,
      emailSent: emailResult.sent,
      emailMode: emailResult.mode,
      booking: {
        ...updated,
        seats: JSON.parse(String(updated.seats)),
        snack_items: JSON.parse(String(updated.snack_items || "[]"))
      }
    });
  });
  app.post("/api/bookings/:id/cancel-pending", requireAuth, (req, res) => {
    if (!req.user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const { id } = req.params;
    const booking = db.prepare("SELECT id, booking_status FROM bookings WHERE id = ? AND user_id = ?").get(id, req.user.id);
    if (!booking || booking.booking_status !== "pending") {
      res.json({ ok: true });
      return;
    }
    db.prepare("UPDATE bookings SET booking_status = 'cancelled', payment_status = 'failed' WHERE id = ?").run(id);
    db.prepare("DELETE FROM seat_locks WHERE booking_id = ?").run(id);
    res.json({ ok: true });
  });
  app.get("/api/bookings/my", requireAuth, (req, res) => {
    if (!req.user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const rows = db.prepare(
      `SELECT * FROM bookings
         WHERE user_id = ? AND booking_status != 'pending'
         ORDER BY created_at DESC`
    ).all(req.user.id);
    res.json({
      bookings: rows.map((r) => ({
        ...r,
        seats: JSON.parse(String(r.seats)),
        snack_items: JSON.parse(String(r.snack_items || "[]"))
      }))
    });
  });
  app.post("/api/bookings/:id/cancel", requireAuth, (req, res) => {
    if (!req.user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const { id } = req.params;
    const booking = db.prepare("SELECT id FROM bookings WHERE id = ? AND user_id = ?").get(id, req.user.id);
    if (!booking) {
      res.status(404).json({ error: "Booking not found." });
      return;
    }
    db.prepare("UPDATE bookings SET booking_status = 'cancelled' WHERE id = ?").run(id);
    db.prepare("DELETE FROM seat_locks WHERE booking_id = ?").run(id);
    res.json({ ok: true });
  });
  app.post("/api/contact", (req, res) => {
    const { name, email, message } = req.body;
    if (!name?.trim() || !email?.trim() || !message?.trim()) {
      res.status(400).json({ error: "Name, email, and message are required." });
      return;
    }
    db.prepare(
      `INSERT INTO contact_messages (id, name, email, message, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(`msg_${crypto3.randomBytes(6).toString("hex")}`, name.trim(), email.trim(), message.trim(), (/* @__PURE__ */ new Date()).toISOString());
    res.status(201).json({ ok: true });
  });
  app.get("/api/admin/overview", requireAuth, requireAdmin, (_req, res) => {
    const totalMovies = db.prepare("SELECT COUNT(*) as c FROM movies").get().c;
    const totalCustomers = db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'customer'").get().c;
    const totalBookings = db.prepare("SELECT COUNT(*) as c FROM bookings WHERE booking_status = 'confirmed'").get().c;
    const revenueRow = db.prepare("SELECT COALESCE(SUM(final_amount), 0) as total FROM bookings WHERE payment_status = 'paid' AND booking_status = 'confirmed'").get();
    const recentBookings = db.prepare("SELECT * FROM bookings WHERE booking_status != 'pending' ORDER BY created_at DESC LIMIT 10").all();
    res.json({
      totalMovies,
      totalCustomers,
      totalBookings,
      totalRevenue: Number(revenueRow.total || 0),
      recentBookings: recentBookings.map((b) => ({
        ...b,
        seats: JSON.parse(String(b.seats)),
        snack_items: JSON.parse(String(b.snack_items || "[]"))
      }))
    });
  });
  app.get("/api/admin/movies", requireAuth, requireAdmin, (_req, res) => {
    const rows = db.prepare("SELECT * FROM movies ORDER BY featured_order ASC, created_at DESC").all();
    res.json({ movies: rows.map(mapMovieRow) });
  });
  app.post("/api/admin/movies", requireAuth, requireAdmin, async (req, res) => {
    const body = req.body;
    if (!body.title?.trim() || !body.language?.trim() || !Array.isArray(body.genres) || body.genres.length === 0) {
      res.status(400).json({ error: "Movie title, language, and at least one genre are required." });
      return;
    }
    if (body.posterUrl && !isSafePosterOrTrailerUrl(body.posterUrl, true)) {
      res.status(400).json({ error: "Poster must be a valid HTTPS URL or uploaded image file (max 2MB)." });
      return;
    }
    if (body.trailerUrl && !isSafePosterOrTrailerUrl(body.trailerUrl, false)) {
      res.status(400).json({ error: "Trailer must be a valid HTTP/HTTPS URL." });
      return;
    }
    const id = `mov_${crypto3.randomBytes(6).toString("hex")}`;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const minOrderRow = db.prepare("SELECT COALESCE(MIN(featured_order), 1) as m FROM movies").get();
    const featuredOrder = Math.min(0, minOrderRow.m - 1);
    let storedPosterUrl = (body.posterUrl || "").trim();
    let posterSource = storedPosterUrl ? "manual" : "";
    let posterSyncedAt = storedPosterUrl ? now : "";
    if (storedPosterUrl.startsWith("data:image/")) {
      storedPosterUrl = saveUploadedPosterDataUri(id, storedPosterUrl);
    }
    db.prepare(
      `INSERT INTO movies (
        id, title, language, genres, duration, rating, release_year, release_date,
        status, is_trending, is_top_rated, is_popular, certificate, director, synopsis,
        poster_url, poster_source, poster_synced_at, trailer_url, artwork_variant, base_price, featured_order, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?)`
    ).run(
      id,
      body.title.trim(),
      body.language.trim(),
      JSON.stringify(body.genres),
      (body.duration || "2h 15m").trim(),
      Math.min(5, Math.max(1, Number(body.rating || 4.5))),
      Number(body.releaseYear || 2026),
      (body.releaseDate || "2026-12-15").trim(),
      body.status || "now_showing",
      body.isTrending ? 1 : 0,
      body.isTopRated ? 1 : 0,
      body.isPopular ? 1 : 0,
      (body.certificate || "UA").trim(),
      (body.director || "").trim(),
      (body.synopsis || "").trim(),
      storedPosterUrl,
      posterSource,
      posterSyncedAt,
      (body.trailerUrl || "").trim(),
      Math.max(100, Number(body.basePrice || 240)),
      featuredOrder,
      now
    );
    if (!storedPosterUrl) {
      await syncSingleMoviePoster(id, { apply: true }).catch(() => {
      });
    }
    const created = db.prepare("SELECT * FROM movies WHERE id = ?").get(id);
    res.status(201).json({ movie: mapMovieRow(created) });
  });
  app.put("/api/admin/movies/:id", requireAuth, requireAdmin, (req, res) => {
    const id = String(req.params.id || "");
    const existing = db.prepare("SELECT * FROM movies WHERE id = ?").get(id);
    if (!existing) {
      res.status(404).json({ error: "Movie not found." });
      return;
    }
    const body = req.body;
    if (body.posterUrl && !isSafePosterOrTrailerUrl(body.posterUrl, true)) {
      res.status(400).json({ error: "Poster must be a valid HTTPS URL or uploaded image file (max 2MB)." });
      return;
    }
    if (body.trailerUrl && !isSafePosterOrTrailerUrl(body.trailerUrl, false)) {
      res.status(400).json({ error: "Trailer must be a valid HTTP/HTTPS URL." });
      return;
    }
    let nextPosterUrl = body.posterUrl !== void 0 ? body.posterUrl.trim() : existing.poster_url;
    let nextPosterSource = existing.poster_source || "";
    let nextPosterSyncedAt = existing.poster_synced_at || "";
    if (body.posterUrl !== void 0 && body.posterUrl.trim() !== existing.poster_url) {
      if (nextPosterUrl.startsWith("data:image/")) {
        nextPosterUrl = saveUploadedPosterDataUri(id, nextPosterUrl);
      }
      nextPosterSource = nextPosterUrl ? "manual" : "";
      nextPosterSyncedAt = nextPosterUrl ? (/* @__PURE__ */ new Date()).toISOString() : "";
    }
    db.prepare(
      `UPDATE movies SET
        title = ?, language = ?, genres = ?, duration = ?, rating = ?, release_year = ?, release_date = ?,
        status = ?, is_trending = ?, is_top_rated = ?, is_popular = ?, certificate = ?, director = ?,
        synopsis = ?, poster_url = ?, poster_source = ?, poster_synced_at = ?, trailer_url = ?, base_price = ?
       WHERE id = ?`
    ).run(
      (body.title ?? existing.title).trim(),
      (body.language ?? existing.language).trim(),
      JSON.stringify(body.genres ?? JSON.parse(existing.genres)),
      (body.duration ?? existing.duration).trim(),
      Math.min(5, Math.max(1, Number(body.rating ?? existing.rating))),
      Number(body.releaseYear ?? existing.release_year),
      (body.releaseDate ?? existing.release_date).trim(),
      body.status ?? existing.status,
      body.isTrending !== void 0 ? body.isTrending ? 1 : 0 : existing.is_trending,
      body.isTopRated !== void 0 ? body.isTopRated ? 1 : 0 : existing.is_top_rated,
      body.isPopular !== void 0 ? body.isPopular ? 1 : 0 : existing.is_popular,
      (body.certificate ?? existing.certificate).trim(),
      (body.director ?? existing.director).trim(),
      (body.synopsis ?? existing.synopsis).trim(),
      nextPosterUrl,
      nextPosterSource,
      nextPosterSyncedAt,
      body.trailerUrl !== void 0 ? body.trailerUrl.trim() : existing.trailer_url,
      Math.max(100, Number(body.basePrice ?? existing.base_price)),
      id
    );
    const updated = db.prepare("SELECT * FROM movies WHERE id = ?").get(id);
    res.json({ movie: mapMovieRow(updated) });
  });
  app.delete("/api/admin/movies/:id", requireAuth, requireAdmin, (req, res) => {
    const { id } = req.params;
    const info = db.prepare("DELETE FROM movies WHERE id = ?").run(id);
    if (info.changes === 0) {
      res.status(404).json({ error: "Movie not found." });
      return;
    }
    res.json({ ok: true });
  });
  app.get("/api/admin/bookings", requireAuth, requireAdmin, (_req, res) => {
    const rows = db.prepare("SELECT * FROM bookings ORDER BY created_at DESC").all();
    res.json({
      bookings: rows.map((b) => ({
        ...b,
        seats: JSON.parse(String(b.seats)),
        snack_items: JSON.parse(String(b.snack_items || "[]"))
      }))
    });
  });
  app.patch("/api/admin/bookings/:id/status", requireAuth, requireAdmin, (req, res) => {
    const { id } = req.params;
    const { bookingStatus } = req.body;
    if (!bookingStatus || !["confirmed", "cancelled"].includes(bookingStatus)) {
      res.status(400).json({ error: "Invalid booking status." });
      return;
    }
    db.prepare("UPDATE bookings SET booking_status = ? WHERE id = ?").run(bookingStatus, id);
    if (bookingStatus === "cancelled") {
      db.prepare("DELETE FROM seat_locks WHERE booking_id = ?").run(id);
    }
    res.json({ ok: true });
  });
  app.get("/api/admin/customers", requireAuth, requireAdmin, (_req, res) => {
    const customers = db.prepare(
      `SELECT u.id, u.name, u.email, u.phone, u.status, u.created_at,
                COUNT(b.id) as booking_count,
                COALESCE(SUM(CASE WHEN b.payment_status = 'paid' AND b.booking_status = 'confirmed' THEN b.final_amount ELSE 0 END), 0) as total_spent
         FROM users u
         LEFT JOIN bookings b ON u.id = b.user_id AND b.booking_status != 'pending'
         WHERE u.role = 'customer'
         GROUP BY u.id
         ORDER BY u.created_at DESC`
    ).all();
    res.json({ customers });
  });
  app.get("/api/admin/customers/:id/bookings", requireAuth, requireAdmin, (req, res) => {
    const rows = db.prepare("SELECT * FROM bookings WHERE user_id = ? AND booking_status != 'pending' ORDER BY created_at DESC").all(req.params.id);
    res.json({
      bookings: rows.map((b) => ({
        ...b,
        seats: JSON.parse(String(b.seats)),
        snack_items: JSON.parse(String(b.snack_items || "[]"))
      }))
    });
  });
  app.patch("/api/admin/customers/:id", requireAuth, requireAdmin, (req, res) => {
    const { status } = req.body;
    if (!status || !["active", "suspended"].includes(status)) {
      res.status(400).json({ error: "Status must be active or suspended." });
      return;
    }
    db.prepare("UPDATE users SET status = ? WHERE id = ? AND role = 'customer'").run(status, req.params.id);
    res.json({ ok: true });
  });
  app.get("/api/admin/coupons", requireAuth, requireAdmin, (_req, res) => {
    const rows = db.prepare("SELECT * FROM coupons ORDER BY created_at DESC").all();
    res.json({
      coupons: rows.map((c) => ({
        id: c.id,
        code: c.code,
        title: c.title,
        description: c.description,
        discountType: c.discount_type,
        discountValue: c.discount_value,
        maxDiscount: c.max_discount,
        minAmount: c.min_amount,
        expiryDate: c.expiry_date,
        maxUsesPerUser: c.max_uses_per_user,
        isActive: Boolean(c.is_active)
      }))
    });
  });
  app.post("/api/admin/coupons", requireAuth, requireAdmin, (req, res) => {
    const body = req.body;
    if (!body.code?.trim() || !body.title?.trim() || !body.discountValue) {
      res.status(400).json({ error: "Coupon code, title, and discount value are required." });
      return;
    }
    const cleanCode = body.code.trim().toUpperCase();
    const exists = db.prepare("SELECT id FROM coupons WHERE UPPER(code) = ?").get(cleanCode);
    if (exists) {
      res.status(409).json({ error: "A coupon with this code already exists." });
      return;
    }
    const id = `cp_${crypto3.randomBytes(6).toString("hex")}`;
    db.prepare(
      `INSERT INTO coupons (
        id, code, title, description, discount_type, discount_value,
        max_discount, min_amount, expiry_date, max_uses_per_user, is_active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      cleanCode,
      body.title.trim(),
      (body.description || "").trim(),
      body.discountType === "flat" ? "flat" : "percent",
      Number(body.discountValue),
      Number(body.maxDiscount || 0),
      Number(body.minAmount || 0),
      (body.expiryDate || "2027-12-31").trim(),
      Math.max(1, Number(body.maxUsesPerUser || 1)),
      body.isActive === false ? 0 : 1,
      (/* @__PURE__ */ new Date()).toISOString()
    );
    res.status(201).json({ ok: true, id });
  });
  app.put("/api/admin/coupons/:id", requireAuth, requireAdmin, (req, res) => {
    const { id } = req.params;
    const existing = db.prepare("SELECT * FROM coupons WHERE id = ?").get(id);
    if (!existing) {
      res.status(404).json({ error: "Coupon not found." });
      return;
    }
    const body = req.body;
    db.prepare(
      `UPDATE coupons SET
        code = ?, title = ?, description = ?, discount_type = ?, discount_value = ?,
        max_discount = ?, min_amount = ?, expiry_date = ?, max_uses_per_user = ?, is_active = ?
       WHERE id = ?`
    ).run(
      (body.code ?? existing.code).trim().toUpperCase(),
      (body.title ?? existing.title).trim(),
      (body.description ?? existing.description).trim(),
      body.discountType ?? existing.discount_type,
      Number(body.discountValue ?? existing.discount_value),
      Number(body.maxDiscount ?? existing.max_discount),
      Number(body.minAmount ?? existing.min_amount),
      (body.expiryDate ?? existing.expiry_date).trim(),
      Math.max(1, Number(body.maxUsesPerUser ?? existing.max_uses_per_user)),
      body.isActive !== void 0 ? body.isActive ? 1 : 0 : existing.is_active,
      id
    );
    res.json({ ok: true });
  });
  app.delete("/api/admin/coupons/:id", requireAuth, requireAdmin, (req, res) => {
    db.prepare("DELETE FROM coupons WHERE id = ?").run(req.params.id);
    res.json({ ok: true });
  });
  app.get("/api/admin/snacks", requireAuth, requireAdmin, (_req, res) => {
    const rows = db.prepare("SELECT * FROM snacks ORDER BY sort_order ASC, created_at DESC").all();
    res.json({ snacks: rows.map(mapSnackRow) });
  });
  app.post("/api/admin/snacks", requireAuth, requireAdmin, (req, res) => {
    const body = req.body;
    if (!body.name?.trim() || !body.category || !SNACK_CATEGORIES.includes(body.category)) {
      res.status(400).json({ error: "Valid snack name and category are required." });
      return;
    }
    const price = Number(body.price);
    if (!Number.isFinite(price) || price <= 0) {
      res.status(400).json({ error: "Price must be greater than \u20B90." });
      return;
    }
    if (!body.imageUrl?.trim() || !isSafePosterOrTrailerUrl(body.imageUrl, true)) {
      res.status(400).json({ error: "Valid product image URL or uploaded image file (max 2MB) is required." });
      return;
    }
    const id = `sn_${crypto3.randomBytes(6).toString("hex")}`;
    const maxOrderRow = db.prepare("SELECT COALESCE(MAX(sort_order), 0) as m FROM snacks").get();
    db.prepare(
      `INSERT INTO snacks (id, name, category, description, price, image_url, is_available, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      body.name.trim(),
      body.category,
      (body.description || "").trim(),
      Number(price.toFixed(2)),
      body.imageUrl.trim(),
      body.isAvailable === false ? 0 : 1,
      maxOrderRow.m + 1,
      (/* @__PURE__ */ new Date()).toISOString()
    );
    const created = db.prepare("SELECT * FROM snacks WHERE id = ?").get(id);
    res.status(201).json({ snack: mapSnackRow(created) });
  });
  app.put("/api/admin/snacks/:id", requireAuth, requireAdmin, (req, res) => {
    const { id } = req.params;
    const existing = db.prepare("SELECT * FROM snacks WHERE id = ?").get(id);
    if (!existing) {
      res.status(404).json({ error: "Snack product not found." });
      return;
    }
    const body = req.body;
    if (body.category !== void 0 && !SNACK_CATEGORIES.includes(body.category)) {
      res.status(400).json({ error: "Invalid snack category." });
      return;
    }
    if (body.price !== void 0 && (!Number.isFinite(Number(body.price)) || Number(body.price) <= 0)) {
      res.status(400).json({ error: "Price must be greater than \u20B90." });
      return;
    }
    if (body.imageUrl !== void 0 && (!body.imageUrl.trim() || !isSafePosterOrTrailerUrl(body.imageUrl, true))) {
      res.status(400).json({ error: "Valid product image URL or uploaded image file (max 2MB) is required." });
      return;
    }
    db.prepare(
      `UPDATE snacks
       SET name = ?, category = ?, description = ?, price = ?, image_url = ?, is_available = ?
       WHERE id = ?`
    ).run(
      (body.name ?? existing.name).trim(),
      body.category ?? existing.category,
      (body.description ?? existing.description).trim(),
      body.price !== void 0 ? Number(Number(body.price).toFixed(2)) : existing.price,
      body.imageUrl !== void 0 ? body.imageUrl.trim() : existing.image_url,
      body.isAvailable !== void 0 ? body.isAvailable ? 1 : 0 : existing.is_available,
      id
    );
    const updated = db.prepare("SELECT * FROM snacks WHERE id = ?").get(id);
    res.json({ snack: mapSnackRow(updated) });
  });
  app.delete("/api/admin/snacks/:id", requireAuth, requireAdmin, (req, res) => {
    const info = db.prepare("DELETE FROM snacks WHERE id = ?").run(req.params.id);
    if (info.changes === 0) {
      res.status(404).json({ error: "Snack product not found." });
      return;
    }
    res.json({ ok: true });
  });
  app.get("/api/admin/posters/status", requireAuth, requireAdmin, (_req, res) => {
    const rows = db.prepare("SELECT poster_url, poster_source FROM movies").all();
    const missingCount = rows.filter((r) => !r.poster_url).length;
    res.json({
      ...getPosterProviderStatus(),
      totalMovies: rows.length,
      withPosterCount: rows.length - missingCount,
      missingCount
    });
  });
  app.post("/api/admin/posters/sync", requireAuth, requireAdmin, async (req, res) => {
    const { force } = req.body || {};
    try {
      const summary = await syncAllMoviePosters({ force: Boolean(force) });
      res.json(summary);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Poster synchronization failed."
      });
    }
  });
  app.post("/api/admin/posters/:id/fetch", requireAuth, requireAdmin, async (req, res) => {
    const id = String(req.params.id || "");
    const { apply } = req.body || {};
    try {
      const result = await syncSingleMoviePoster(id, { apply: apply !== false });
      const updated = db.prepare("SELECT * FROM movies WHERE id = ?").get(id);
      res.json({
        candidate: result.candidate,
        savedPosterUrl: result.savedPosterUrl,
        movie: mapMovieRow(updated)
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Failed to fetch verified poster."
      });
    }
  });
  app.put("/api/admin/posters/:id", requireAuth, requireAdmin, (req, res) => {
    const id = String(req.params.id || "");
    const { posterUrl } = req.body;
    const existing = db.prepare("SELECT id FROM movies WHERE id = ?").get(id);
    if (!existing) {
      res.status(404).json({ error: "Movie not found." });
      return;
    }
    if (!posterUrl?.trim() || !isSafePosterOrTrailerUrl(posterUrl, true)) {
      res.status(400).json({ error: "Valid HTTPS URL or uploaded image file (max 2MB) is required." });
      return;
    }
    let finalUrl = posterUrl.trim();
    if (finalUrl.startsWith("data:image/")) {
      finalUrl = saveUploadedPosterDataUri(id, finalUrl);
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    db.prepare(
      `UPDATE movies SET poster_url = ?, poster_source = 'manual', poster_synced_at = ? WHERE id = ?`
    ).run(finalUrl, now, id);
    const updated = db.prepare("SELECT * FROM movies WHERE id = ?").get(id);
    res.json({ movie: mapMovieRow(updated) });
  });
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path5.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (req, res) => {
      if (req.path.startsWith("/api/")) {
        res.status(404).json({ error: "API endpoint not found." });
        return;
      }
      res.sendFile(path5.join(distDir, "index.html"));
    });
  }
  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`MovieBook full-stack server running on http://0.0.0.0:${PORT}`);
    syncAllMoviePosters({ force: false }).then((res) => {
      if (res.updated > 0 || res.failed > 0) {
        console.log(
          `Poster auto-sync complete: ${res.updated} updated, ${res.skipped} already present, ${res.failed} failed`
        );
      }
    }).catch((err) => {
      console.error("Startup poster sync warning:", err);
    });
  });
  const shutdown = () => {
    server.close(() => {
      try {
        db.close();
      } catch {
      }
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5e3).unref();
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}
startServer().catch((err) => {
  console.error("Failed to start MovieBook server:", err);
  process.exit(1);
});
