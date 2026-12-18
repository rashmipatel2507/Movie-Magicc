export type CategoryId =
  | 'now-showing'
  | 'upcoming'
  | 'trending'
  | 'top-rated'
  | 'popular';

export type ActivePage =
  | 'home'
  | 'movies'
  | 'snacks'
  | 'offers'
  | 'about'
  | 'contact'
  | 'booking'
  | 'profile'
  | 'admin';

export type SnackCategory = 'Popcorn' | 'Beverages' | 'Quick Bites' | 'Combos';

export interface SnackItem {
  id: string;
  name: string;
  category: SnackCategory;
  description: string;
  price: number;
  imageUrl: string;
  isAvailable: boolean;
  sortOrder: number;
}

export interface SnackCartItem {
  id: string;
  name: string;
  category: SnackCategory | string;
  price: number;
  quantity: number;
  subtotal: number;
  imageUrl?: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: 'customer' | 'admin';
  created_at?: string;
}

export interface Movie {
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
  tmdbId?: string;
  posterSource?: string;
  posterSyncedAt?: string;
  trailerUrl?: string;
  artworkVariant?: string;
  basePrice: number;
  featuredOrder: number;
}

export interface Theatre {
  id: string;
  name: string;
  location: string;
  distance: string;
  format: string;
  amenities: string[];
  priceMultiplier: number;
}

export interface Showtime {
  id: string;
  time: string;
  label: string;
  format: string;
  priceDelta: number;
}

export interface Coupon {
  id: string;
  code: string;
  title: string;
  description: string;
  discountType: 'percent' | 'flat';
  discountValue: number;
  maxDiscount: number;
  minAmount: number;
  expiryDate: string;
  maxUsesPerUser: number;
  isActive?: boolean;
}

export interface BookingRecord {
  id: string;
  booking_ref: string;
  user_id: string;
  movie_id: string;
  movie_title: string;
  movie_language: string;
  theatre_id: string;
  theatre_name: string;
  theatre_location: string;
  date_iso: string;
  date_label: string;
  showtime_id: string;
  showtime_time: string;
  format: string;
  seats: string[];
  seat_count: number;
  seat_tier_summary: string;
  original_amount: number;
  convenience_fee: number;
  snack_items?: SnackCartItem[];
  snacks_amount?: number;
  coupon_code: string;
  discount_amount: number;
  final_amount: number;
  payment_method: string;
  payment_provider: string;
  payment_reference: string;
  payment_status: 'pending' | 'paid' | 'failed';
  booking_status: 'pending' | 'confirmed' | 'cancelled';
  email_sent: number;
  email_html?: string;
  guest_name: string;
  guest_email: string;
  guest_phone: string;
  created_at: string;
}
